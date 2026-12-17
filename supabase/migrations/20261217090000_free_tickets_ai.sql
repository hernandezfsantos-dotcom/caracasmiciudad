-- Private ticket and quota storage; only narrow authenticated RPCs are exposed.
create schema if not exists mv_private;
revoke all on schema mv_private from public, anon, authenticated;
grant usage on schema mv_private to authenticated;
create table if not exists mv_private.tickets (
 reserva_id uuid primary key references public.reservas(id) on delete cascade,
 token uuid not null unique default gen_random_uuid(),
 used_at timestamptz,
 used_by uuid references auth.users(id)
);
alter table mv_private.tickets enable row level security;
revoke all on mv_private.tickets from public, anon, authenticated;
create table if not exists mv_private.ai_requests (
 id bigint generated always as identity primary key,
 user_id uuid not null,
 created_at timestamptz not null default now()
);
alter table mv_private.ai_requests enable row level security;
revoke all on mv_private.ai_requests from public, anon, authenticated;

create or replace function mv_private.ticket_for_reservation(p_reserva uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.reservas; a public.anuncios; t mv_private.tickets;
begin
 if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
 select * into r from public.reservas where id=p_reserva and cliente_id=auth.uid() for update;
 if not found or r.estado <> 'confirmada' or r.total is distinct from 0 then raise exception 'Entrada no disponible.'; end if;
 select * into a from public.anuncios where id=r.anuncio_id;
 if not found or a.estado <> 'publicado' or a.fecha_inicio is null or now() > coalesce(a.fecha_fin,a.fecha_inicio + interval '12 hours') then raise exception 'La actividad ya no está disponible.'; end if;
 insert into mv_private.tickets(reserva_id) values(r.id) on conflict(reserva_id) do nothing;
 select * into t from mv_private.tickets where reserva_id=r.id;
 return jsonb_build_object('token','MV1:'||t.token,'used_at',t.used_at,'cantidad',r.cantidad);
end $$;
create or replace function mv_private.redeem_ticket(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare t mv_private.tickets; r public.reservas; a public.anuncios; v uuid;
begin
 if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
 if p_token is null or p_token !~* '^MV1:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'Código no válido.'; end if;
 v=substring(p_token from 5)::uuid;
 select * into t from mv_private.tickets where token=v;
 if not found then raise exception 'Entrada no válida para tu cuenta.'; end if;
 -- Lock reservation first, following the same order as issuance and cancellation.
 select * into r from public.reservas where id=t.reserva_id for update;
 select * into a from public.anuncios where id=r.anuncio_id;
 if not found or a.anunciante_id is distinct from auth.uid() then raise exception 'Entrada no válida para tu cuenta.'; end if;
 select * into t from mv_private.tickets where reserva_id=r.id for update;
 if t.used_at is not null then raise exception 'Esta entrada ya fue utilizada.'; end if;
 if r.estado <> 'confirmada' or r.total is distinct from 0 or a.estado <> 'publicado' or a.fecha_inicio is null then raise exception 'Entrada no disponible.'; end if;
 if now() < a.fecha_inicio - interval '2 hours' then raise exception 'El control de acceso abre dos horas antes del evento.'; end if;
 if now() > coalesce(a.fecha_fin,a.fecha_inicio + interval '12 hours') then raise exception 'La entrada ha caducado.'; end if;
 update mv_private.tickets set used_at=now(),used_by=auth.uid() where reserva_id=r.id;
 update public.reservas set estado='completada',actualizada=now() where id=r.id;
 return jsonb_build_object('titulo',a.titulo,'cantidad',r.cantidad,'validada',true);
end $$;
create or replace function mv_private.take_ai_quota()
returns boolean language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid();
begin
 if u is null or not exists(select 1 from public.perfiles where id=u and tipo in ('particular','empresa')) then return false; end if;
 -- Serialize limits even for concurrent calls; max 5/user and 20 total per UTC day.
 perform pg_catalog.pg_advisory_xact_lock(728407121);
 delete from mv_private.ai_requests where created_at < now() - interval '2 days';
 if (select count(*) from mv_private.ai_requests where created_at >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') >=20 or
 (select count(*) from mv_private.ai_requests where user_id=u and created_at >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC') >=5 then return false; end if;
 insert into mv_private.ai_requests(user_id) values(u);
 return true;
end $$;
revoke all on function mv_private.ticket_for_reservation(uuid),mv_private.redeem_ticket(text),mv_private.take_ai_quota() from public,anon,authenticated;
grant execute on function mv_private.ticket_for_reservation(uuid),mv_private.redeem_ticket(text),mv_private.take_ai_quota() to authenticated;
create or replace function public.mv_ticket(p_reserva uuid) returns jsonb language sql security invoker set search_path='' as $$select mv_private.ticket_for_reservation(p_reserva)$$;
create or replace function public.mv_redeem(p_token text) returns jsonb language sql security invoker set search_path='' as $$select mv_private.redeem_ticket(p_token)$$;
create or replace function public.mv_ai_quota() returns boolean language sql security invoker set search_path='' as $$select mv_private.take_ai_quota()$$;
revoke all on function public.mv_ticket(uuid),public.mv_redeem(text),public.mv_ai_quota() from public,anon,authenticated;
grant execute on function public.mv_ticket(uuid),public.mv_redeem(text),public.mv_ai_quota() to authenticated;
