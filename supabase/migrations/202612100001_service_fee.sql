-- Apply after marketplace.sql and the existing migrations.
begin;

create table public.configuracion_cobros (
  unica boolean primary key default true check (unica),
  tasa_servicio_pb integer not null check (tasa_servicio_pb between 0 and 10000)
);
insert into public.configuracion_cobros (tasa_servicio_pb) values (1000);
alter table public.configuracion_cobros enable row level security;
revoke all on public.configuracion_cobros from public, anon, authenticated;

create function public.tasa_servicio_actual() returns integer
language sql stable security definer set search_path = '' as $$
  select tasa_servicio_pb from public.configuracion_cobros where unica;
$$;

create function public.configurar_tasa_servicio(nueva_tasa_pb integer) returns void
language plpgsql security definer set search_path = '' as $$
declare anterior integer;
begin
  if not public.es_admin() then raise exception 'Acceso restringido.'; end if;
  if nueva_tasa_pb is null or nueva_tasa_pb not between 0 and 10000 then
    raise exception 'Escribe un porcentaje entre 0 y 100.';
  end if;
  select tasa_servicio_pb into strict anterior from public.configuracion_cobros where unica for update;
  if anterior = nueva_tasa_pb then return; end if;
  update public.configuracion_cobros set tasa_servicio_pb = nueva_tasa_pb where unica;
  insert into public.acciones_admin(actor, accion, objeto, detalle)
  values (auth.uid(), 'configurar_tasa_servicio', 'configuracion_cobros',
          pg_catalog.jsonb_build_object('anterior_pb', anterior, 'nueva_pb', nueva_tasa_pb)::text);
end;
$$;

-- An estimate for the organizer. Future checkout must read the ticket price in the database
-- and persist the applied rate, subtotal and service charge when it creates an order.
create function public.simular_cargo_servicio(precio numeric)
returns table(organizador numeric, cargo numeric, total numeric, tasa_pb integer)
language plpgsql stable security invoker set search_path = '' as $$
declare tasa integer;
declare cargo_estimado numeric;
begin
  if precio is null or precio not between 0 and 100000000 or precio <> pg_catalog.round(precio, 2) then
    raise exception 'Revisa el importe de la entrada.';
  end if;
  tasa := public.tasa_servicio_actual();
  cargo_estimado := pg_catalog.round(precio * tasa / 10000, 2);
  return query select precio, cargo_estimado, precio + cargo_estimado, tasa;
end;
$$;

revoke all on function public.tasa_servicio_actual(), public.configurar_tasa_servicio(integer),
  public.simular_cargo_servicio(numeric) from public, anon, authenticated;
grant execute on function public.tasa_servicio_actual(), public.configurar_tasa_servicio(integer),
  public.simular_cargo_servicio(numeric) to authenticated;

alter table public.anuncios
  add column modalidad text,
  add column enlace_externo text,
  add constraint anuncios_modalidad_valida check ((
    (modalidad is null and enlace_externo is null)
    or (modalidad in ('gratis_informativa', 'gratis_reserva') and precio = 0 and enlace_externo is null)
    or (modalidad = 'pago_interno' and precio > 0 and enlace_externo is null)
    or (modalidad = 'pago_externo' and precio > 0 and enlace_externo is not null
        and length(enlace_externo) <= 1200
        and enlace_externo ~* '^https://[a-z0-9][a-z0-9.-]*\.[a-z]{2,}([/?#][^[:space:][:cntrl:]]*)?$')
  ) is true);

-- Keep the historical acceptance field and preserve existing reservations.
create or replace function public.proteger_anuncio() returns trigger language plpgsql security definer
set search_path='' as $$
declare p public.perfiles; ocupados int;
begin
 if auth.uid() is null or public.es_admin() then return new; end if;
 if new.anunciante_id<>auth.uid() then raise exception 'Solo puedes gestionar tus propios anuncios.'; end if;
 select * into p from public.perfiles where id=auth.uid();
 if p.tipo is null or p.tipo='cliente' then raise exception 'Completa tu perfil de anunciante.'; end if;
 if tg_op='UPDATE' then
   if new.id<>old.id or new.anunciante_id<>old.anunciante_id then raise exception 'No puedes cambiar el propietario.'; end if;
   select coalesce(sum(cantidad),0) into ocupados from public.reservas where anuncio_id=old.id and estado in ('pendiente','confirmada','completada');
   if new.cupos<ocupados then raise exception 'Los cupos deben cubrir las reservas existentes.'; end if;
   if ocupados>0 and (old.fecha_inicio,old.municipio,old.zona,old.direccion,old.precio,old.moneda,coalesce(old.modalidad,case when old.precio=0 then 'gratis_reserva' end),old.enlace_externo) is distinct from
    (new.fecha_inicio,new.municipio,new.zona,new.direccion,new.precio,new.moneda,coalesce(new.modalidad,case when new.precio=0 then 'gratis_reserva' end),new.enlace_externo) then
     raise exception 'La fecha, el lugar y el precio quedan fijos cuando hay reservas activas.';
   end if;
   if new.estado='pausado' and (to_jsonb(new)-'estado')=(to_jsonb(old)-'estado') then return new; end if;
 end if;
 if new.fecha_inicio is null or new.fecha_inicio<=now() or new.cupos is null or new.cupos not between 1 and 5000
 or length(trim(new.titulo)) not between 1 and 95 or length(trim(new.descripcion)) not between 1 and 3000
 or coalesce(length(trim(new.direccion)),0) not between 1 and 180 or new.precio>100000000 or new.precio<>round(new.precio,2)
 or (new.precio>0 and new.modalidad is null and length(trim(new.instrucciones))=0) or length(new.instrucciones)>1200 or length(new.condiciones)>1200
 or coalesce(new.whatsapp,'') !~ '^\+?[0-9]{8,15}$'
 then raise exception 'Revisa el precio, la fecha, el contacto y los cupos.'; end if;
 if not exists(select 1 from public.categorias where nombre=new.categoria and activa) or
 not exists(select 1 from public.zonas where municipio=new.municipio and nombre=new.zona and activa)
 then raise exception 'Selecciona una categoría y una zona activas.'; end if;
 if cardinality(new.imagenes) not between 1 and 5 or exists(
   select 1 from unnest(new.imagenes) f where split_part(f,'/',1)<>auth.uid()::text
   or not exists(select 1 from storage.objects o where o.bucket_id='anuncios' and o.name=f)
 ) then raise exception 'Sube entre una y cinco fotos propias.'; end if;
 new.organizador=coalesce(nullif(trim(p.empresa),''),p.nombre);
 new.estado='pendiente'; new.motivo=null;
 return new;
end;
$$;
create or replace function public.pedir_reserva(actividad uuid, plazas integer) returns uuid
language plpgsql security definer set search_path='' as $$
declare a public.anuncios; r uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.perfiles where id=auth.uid()) then raise exception 'Completa tu perfil para reservar.'; end if;
 if plazas is null or plazas not between 1 and 100 then raise exception 'Indica entre 1 y 100 participantes.'; end if;
 select * into a from public.anuncios where id=actividad for update;
 if a.id is null or a.estado<>'publicado' or a.anunciante_id=auth.uid() or a.fecha_inicio is null or a.fecha_inicio<=now() then raise exception 'Esta actividad no se puede reservar.'; end if;
 if a.modalidad = 'gratis_informativa' then raise exception 'Esta actividad no requiere reserva.'; end if;
 if a.precio is distinct from 0 then raise exception 'El pago en línea todavía no está disponible.'; end if;
 select id into r from public.reservas where anuncio_id=actividad and cliente_id=auth.uid() and estado in ('pendiente','confirmada');
 if r is not null then return r; end if;
 if coalesce(a.cupos,0) < plazas + (select coalesce(sum(cantidad),0) from public.reservas where anuncio_id=actividad and estado in ('pendiente','confirmada','completada')) then raise exception 'Ya no hay suficientes plazas.'; end if;
 insert into public.reservas(cliente_id,anuncio_id,cantidad,total,moneda,estado) values(auth.uid(),actividad,plazas,0,a.moneda,'confirmada') returning id into r;
 return r;
end;
$$;

commit;
