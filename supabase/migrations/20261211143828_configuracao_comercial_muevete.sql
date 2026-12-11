-- Configuration and server-side estimates only. No payment methods or charges are enabled.
begin;

create table public.configuracion_comercial (
  unica boolean primary key default true check (unica),
  modelo text not null,
  tasa_pb integer not null check (tasa_pb between 0 and 10000),
  parte_comprador_pb integer not null,
  constraint configuracion_comercial_modelo_valido check (
    (modelo = 'organizador' and parte_comprador_pb = 0)
    or (modelo = 'comprador' and parte_comprador_pb = 10000)
    or (modelo = 'repartido' and parte_comprador_pb between 1 and 9999)
  )
);
insert into public.configuracion_comercial (modelo,tasa_pb,parte_comprador_pb)
values ('organizador',1500,0);
alter table public.configuracion_comercial enable row level security;
revoke all on public.configuracion_comercial from public, anon, authenticated;

create function public.ver_configuracion_comercial() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.es_admin() then raise exception 'Acceso restringido.'; end if;
  return (select to_jsonb(c) - 'unica' from public.configuracion_comercial c where unica);
end;
$$;

create function public.actualizar_configuracion_comercial(nuevo_modelo text, nueva_tasa_pb integer, nueva_parte_comprador_pb integer)
returns void language plpgsql security definer set search_path = '' as $$
declare anterior public.configuracion_comercial;
begin
  if not public.es_admin() then raise exception 'Acceso restringido.'; end if;
  if nueva_tasa_pb is null or nueva_tasa_pb not between 0 and 10000
    or not (case nuevo_modelo
      when 'organizador' then nueva_parte_comprador_pb = 0
      when 'comprador' then nueva_parte_comprador_pb = 10000
      when 'repartido' then nueva_parte_comprador_pb between 1 and 9999
      else false end) is true then
    raise exception 'Revisa el modelo, la comisión y el reparto.';
  end if;
  select * into strict anterior from public.configuracion_comercial where unica for update;
  if (anterior.modelo,anterior.tasa_pb,anterior.parte_comprador_pb) =
     (nuevo_modelo,nueva_tasa_pb,nueva_parte_comprador_pb) then return; end if;
  update public.configuracion_comercial
     set modelo=nuevo_modelo,tasa_pb=nueva_tasa_pb,parte_comprador_pb=nueva_parte_comprador_pb
   where unica;
  insert into public.acciones_admin(actor,accion,objeto,detalle)
  values (auth.uid(),'configurar_comision','configuracion_comercial',
    jsonb_build_object('anterior',to_jsonb(anterior)-'unica','actual',public.ver_configuracion_comercial())::text);
end;
$$;

-- Estimates are in the input currency, with no currency conversion. The total commission
-- is rounded once; its remainder after the buyer share belongs to the organizer share.
create function public.simular_desglose_comercial(subtotal numeric, moneda text)
returns table(modelo text,tasa_pb integer,precio_entrada numeric,cargo_comprador numeric,
  cargo_organizador numeric,total_comprador numeric,importe_organizador numeric,ingreso_plataforma numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  ajustes public.configuracion_comercial;
  cargo numeric;
  parte_comprador numeric;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
  if subtotal is null or subtotal not between 0 and 10000000000 or subtotal <> round(subtotal,2)
     or moneda is null or moneda not in ('USD','VES') then
    raise exception 'Revisa el importe y la moneda.';
  end if;
  select * into strict ajustes from public.configuracion_comercial where unica;
  cargo := round(subtotal*ajustes.tasa_pb/10000,2);
  parte_comprador := round(cargo*ajustes.parte_comprador_pb/10000,2);
  return query select ajustes.modelo,ajustes.tasa_pb,subtotal,parte_comprador,cargo-parte_comprador,
    subtotal+parte_comprador,subtotal-(cargo-parte_comprador),cargo;
end;
$$;

revoke all on function public.ver_configuracion_comercial(),
  public.actualizar_configuracion_comercial(text,integer,integer),
  public.simular_desglose_comercial(numeric,text) from public, anon, authenticated;
grant execute on function public.ver_configuracion_comercial(),
  public.actualizar_configuracion_comercial(text,integer,integer),
  public.simular_desglose_comercial(numeric,text) to authenticated;

-- Free activities do not require acceptance of the legacy payout terms.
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
   if ocupados>0 and (old.fecha_inicio,old.municipio,old.zona,old.direccion,old.precio,old.moneda) is distinct from
    (new.fecha_inicio,new.municipio,new.zona,new.direccion,new.precio,new.moneda) then
     raise exception 'La fecha, el lugar y el precio quedan fijos cuando hay reservas activas.';
   end if;
   if new.estado='pausado' and (to_jsonb(new)-'estado')=(to_jsonb(old)-'estado') then return new; end if;
 end if;
 if (new.precio > 0 and not new.comision_aceptada) or new.fecha_inicio is null or new.fecha_inicio<=now() or new.cupos is null or new.cupos not between 1 and 5000
 or length(trim(new.titulo)) not between 1 and 95 or length(trim(new.descripcion)) not between 1 and 3000
 or coalesce(length(trim(new.direccion)),0) not between 1 and 180 or new.precio>100000000 or new.precio<>round(new.precio,2)
 or (new.precio>0 and length(trim(new.instrucciones))=0) or length(new.instrucciones)>1200 or length(new.condiciones)>1200
 or coalesce(new.whatsapp,'') !~ '^\+?[0-9]{8,15}$'
 then raise exception 'Revisa el precio, la fecha, el contacto, los cupos y la comisión.'; end if;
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
commit;
