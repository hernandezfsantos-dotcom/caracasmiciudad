-- Behaviour rollback; existing and new rows are not deleted.
BEGIN;
select cron.unschedule('mv-customer-reservation-reminders-15m') where exists (select 1 from cron.job where jobname='mv-customer-reservation-reminders-15m');
drop trigger if exists mv_notice_customer_schedule on public.anuncios;
drop trigger if exists mv_protect_customer_cancellation_terms on public.anuncios;
CREATE OR REPLACE FUNCTION public.gestionar_reserva(reserva uuid, accion text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.reservas; a public.anuncios;
begin
 if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
 select * into r from public.reservas where id=reserva for update;
 select * into a from public.anuncios where id=r.anuncio_id;
 if r.id is null then raise exception 'Reserva no disponible.'; end if;
 if accion='cancelada' and r.cliente_id=auth.uid() and r.estado in ('pendiente','confirmada') and not r.pagada then null;
 elsif a.anunciante_id=auth.uid() and (
 (r.estado='pendiente' and (accion='rechazada' or (accion='confirmada' and r.total=0 and a.estado='publicado' and a.fecha_inicio>now()))) or
 (r.estado='confirmada' and accion='completada' and (r.total=0 or r.pagada))) then null;
 else raise exception 'Este cambio no está disponible.'; end if;
 update public.reservas set estado=accion,actualizada=now() where id=r.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.minhas_reservas()
 RETURNS SETOF jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select to_jsonb(r)||jsonb_build_object(
  'contacto',case when a.anunciante_id=auth.uid() then u.email else null end,
  'anuncio',jsonb_build_object('id',a.id,'titulo',a.titulo,'fecha_inicio',a.fecha_inicio,'whatsapp',a.whatsapp,'instrucciones',a.instrucciones)
 )
 from public.reservas r join public.anuncios a on a.id=r.anuncio_id
 join auth.users u on u.id=r.cliente_id
 where auth.uid() is not null and (r.cliente_id=auth.uid() or a.anunciante_id=auth.uid())
 order by r.actualizada desc
$function$;
-- Leave additive columns, the defensive unique index and reminder history intact.
COMMIT;
