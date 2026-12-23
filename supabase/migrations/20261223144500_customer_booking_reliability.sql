-- Additive, in-place changes. No change to existing reservations, organizer approval or payments.
begin;
set local lock_timeout='5s';

create unique index if not exists reservas_unica_activa on public.reservas(cliente_id,anuncio_id)
 where estado in ('pendiente','confirmada');
alter table public.anuncios add column if not exists cancelacion_permitida boolean,
 add column if not exists cancelacion_hasta timestamptz;
comment on column public.anuncios.cancelacion_permitida is
 'NULL: antes del inicio sin condiciones escritas; con condiciones sin parametrizar, consultar al organizador.';
comment on column public.anuncios.cancelacion_hasta is 'Límite opcional de cancelación; nunca después del inicio.';

create or replace function public.gestionar_reserva(reserva uuid, accion text) returns void
language plpgsql security definer set search_path='' as $$
declare r public.reservas; a public.anuncios;
begin
 if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
 select * into r from public.reservas where id=reserva for update;
 if r.id is null then raise exception 'Reserva no disponible.'; end if;
 select * into a from public.anuncios where id=r.anuncio_id;
 if accion='cancelada' and r.cliente_id=auth.uid() and r.estado in ('pendiente','confirmada') and not r.pagada then
   if a.cancelacion_permitida is false or (a.cancelacion_permitida is null and nullif(btrim(a.condiciones),'') is not null) then
     raise exception 'Consulta al organizador las condiciones para cancelar esta reserva.';
   end if;
   if a.fecha_inicio is null or now() >= least(a.fecha_inicio, coalesce(a.cancelacion_hasta,a.fecha_inicio)) then
     raise exception 'Ya cerró el plazo para cancelar esta reserva.';
   end if;
 elsif a.anunciante_id=auth.uid() and (
 (r.estado='pendiente' and (accion='rechazada' or (accion='confirmada' and r.total=0 and a.estado='publicado' and a.fecha_inicio>now()))) or
 (r.estado='confirmada' and accion='completada' and (r.total=0 or r.pagada))) then null;
 else raise exception 'Este cambio no está disponible.'; end if;
 update public.reservas set estado=accion,actualizada=now() where id=r.id;
end;
$$;

create or replace function public.minhas_reservas() returns setof jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(r)||jsonb_build_object(
  'contacto',case when a.anunciante_id=auth.uid() then u.email else null end,
  'anuncio',jsonb_build_object('id',a.id,'titulo',a.titulo,'fecha_inicio',a.fecha_inicio,'fecha_fin',a.fecha_fin,
    'whatsapp',a.whatsapp,'instrucciones',a.instrucciones,'condiciones',a.condiciones,
    'cancelacion_permitida',a.cancelacion_permitida,'cancelacion_hasta',a.cancelacion_hasta)
 )
 from public.reservas r join public.anuncios a on a.id=r.anuncio_id
 join auth.users u on u.id=r.cliente_id
 where auth.uid() is not null and (r.cliente_id=auth.uid() or a.anunciante_id=auth.uid())
 order by r.actualizada desc
$$;

create or replace function mv_private.protect_customer_cancellation_terms() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if (select auth.uid()) is not null and not public.es_admin() then
   if (old.cancelacion_permitida,old.cancelacion_hasta) is distinct from (new.cancelacion_permitida,new.cancelacion_hasta) then
     raise exception 'Las condiciones de cancelación solo las puede parametrizar administración.';
   end if;
   if old.condiciones is distinct from new.condiciones and exists(
     select 1 from public.reservas r where r.anuncio_id=old.id and r.estado in ('pendiente','confirmada')
   ) then raise exception 'La actividad ya tiene reservas. Solicita el cambio de condiciones a administración.'; end if;
 end if;
 return new;
end $$;
revoke all on function mv_private.protect_customer_cancellation_terms() from public,anon,authenticated;
create trigger mv_protect_customer_cancellation_terms before update of cancelacion_permitida,cancelacion_hasta,condiciones on public.anuncios
 for each row execute function mv_private.protect_customer_cancellation_terms();

create table mv_private.user_reservation_reminders (
 reserva_id uuid not null references public.reservas(id) on delete cascade,
 inicio timestamptz not null,
 primary key(reserva_id,inicio)
);
alter table mv_private.user_reservation_reminders enable row level security;
revoke all on mv_private.user_reservation_reminders from public,anon,authenticated;

create or replace function mv_private.send_customer_reservation_reminders() returns void
language sql security definer set search_path='' as $$
 with due as materialized (
  select r.id,r.cliente_id,a.fecha_inicio,a.titulo
  from public.reservas r join public.anuncios a on a.id=r.anuncio_id
  where r.estado='confirmada' and a.estado='publicado'
   and a.fecha_inicio>now() and a.fecha_inicio<=now()+interval '24 hours'
  for update of r skip locked
 ), inserted as (
  insert into mv_private.user_reservation_reminders(reserva_id,inicio)
  select id,fecha_inicio from due on conflict do nothing returning reserva_id,inicio
 )
 insert into public.notificaciones(usuario_id,mensaje)
 select due.cliente_id,format('Recordatorio · %s · %s (hora de Venezuela)',due.titulo,
     to_char(due.fecha_inicio at time zone 'America/Caracas','DD/MM/YYYY HH24:MI'))
 from inserted join due on due.id=inserted.reserva_id and due.fecha_inicio=inserted.inicio
$$;
revoke all on function mv_private.send_customer_reservation_reminders() from public,anon,authenticated;

create or replace function mv_private.notify_customer_schedule_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if (old.fecha_inicio,old.fecha_fin) is distinct from (new.fecha_inicio,new.fecha_fin)
    and new.estado='publicado' and new.fecha_inicio is not null then
   insert into public.notificaciones(usuario_id,mensaje)
   select distinct r.cliente_id,format('Cambio de horario · %s · inicio %s%s (hora de Venezuela)',new.titulo,
     to_char(new.fecha_inicio at time zone 'America/Caracas','DD/MM/YYYY HH24:MI'),
     case when new.fecha_fin is null then '' else ' · cierre '||to_char(new.fecha_fin at time zone 'America/Caracas','DD/MM/YYYY HH24:MI') end)
   from public.reservas r where r.anuncio_id=new.id and r.estado in ('pendiente','confirmada');
 end if;
 return new;
end $$;
revoke all on function mv_private.notify_customer_schedule_change() from public,anon,authenticated;
create trigger mv_notice_customer_schedule after update of fecha_inicio,fecha_fin on public.anuncios
 for each row execute function mv_private.notify_customer_schedule_change();

select cron.schedule('mv-customer-reservation-reminders-15m','*/15 * * * *','select mv_private.send_customer_reservation_reminders();');
commit;
