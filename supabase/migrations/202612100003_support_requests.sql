begin;

create table public.solicitudes_soporte (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  cliente_id uuid not null references auth.users(id),
  reserva_id uuid references public.reservas(id),
  clase text not null check (clase in ('soporte','reembolso')),
  mensaje text not null check (length(mensaje) between 10 and 1500),
  estado text not null default 'recibida' check (estado in ('recibida','en_revision','cerrada')),
  respuesta text check (length(respuesta) <= 1500),
  creada timestamptz not null default now(),
  actualizada timestamptz not null default now(),
  check (clase <> 'reembolso' or reserva_id is not null)
);
create index solicitudes_soporte_cliente on public.solicitudes_soporte(cliente_id, creada desc);
create unique index solicitudes_reembolso_en_curso on public.solicitudes_soporte(reserva_id)
where clase = 'reembolso' and estado <> 'cerrada';

alter table public.solicitudes_soporte enable row level security;
revoke all on public.solicitudes_soporte from public, anon, authenticated;
grant select on public.solicitudes_soporte to authenticated;
create policy solicitudes_soporte_lectura on public.solicitudes_soporte
for select to authenticated using (cliente_id = (select auth.uid()) or (select public.es_admin()));

create function public.enviar_solicitud_soporte(tipo text, texto text, reserva uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  cliente uuid := auth.uid();
  solicitud uuid;
begin
  if cliente is null then raise exception 'Inicia sesión.'; end if;
  if tipo is null or tipo not in ('soporte','reembolso') or coalesce(length(trim(texto)),0) not between 10 and 1500 then
    raise exception 'Escribe un mensaje de entre 10 y 1500 caracteres.';
  end if;
  if reserva is not null and not exists (
    select 1 from public.reservas r where r.id = reserva and r.cliente_id = cliente
      and (tipo = 'soporte' or (r.pagada and r.total > 0))
  ) then
    raise exception 'La reserva no está disponible para esta solicitud.';
  end if;
  if tipo = 'reembolso' and reserva is null then raise exception 'Selecciona la reserva pagada.'; end if;

  insert into public.solicitudes_soporte(cliente_id, reserva_id, clase, mensaje)
  values (cliente, reserva, tipo, trim(texto))
  on conflict (reserva_id) where clase = 'reembolso' and estado <> 'cerrada' do nothing
  returning id into solicitud;
  if solicitud is null then raise exception 'Ya existe una solicitud de reembolso en curso para esta reserva.'; end if;
  return solicitud;
end;
$$;

create function public.responder_solicitud_soporte(solicitud uuid, nuevo_estado text, texto text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Acceso restringido.'; end if;
  if nuevo_estado is null or nuevo_estado not in ('en_revision','cerrada')
     or coalesce(length(trim(texto)),0) > 1500
     or (nuevo_estado = 'cerrada' and coalesce(length(trim(texto)),0) = 0) then
    raise exception 'Indica el estado y escribe una respuesta para cerrar la solicitud.';
  end if;

  update public.solicitudes_soporte
  set estado = nuevo_estado, respuesta = nullif(trim(texto),''), actualizada = now()
  where id = solicitud and estado <> 'cerrada';
  if not found then raise exception 'La solicitud no está disponible o ya se cerró.'; end if;
  insert into public.acciones_admin(actor, accion, objeto, detalle)
  values (auth.uid(), 'actualizar_solicitud_soporte', solicitud::text, nuevo_estado);
end;
$$;

revoke all on function public.enviar_solicitud_soporte(text,text,uuid),
  public.responder_solicitud_soporte(uuid,text,text) from public, anon, authenticated;
grant execute on function public.enviar_solicitud_soporte(text,text,uuid),
  public.responder_solicitud_soporte(uuid,text,text) to authenticated;
commit;
