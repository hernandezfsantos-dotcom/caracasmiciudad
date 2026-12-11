-- Requires the free-booking migration. Issues entries only for confirmed free reservations.
begin;

create table public.entradas_digitales (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  reserva_id uuid not null references public.reservas(id),
  numero integer not null check (numero > 0),
  utilizada_en timestamptz,
  validada_por uuid references auth.users(id),
  unique (reserva_id, numero),
  check ((utilizada_en is null) = (validada_por is null))
);
alter table public.entradas_digitales enable row level security;
revoke all on public.entradas_digitales from public, anon, authenticated;

-- Reservations and ticket issuance commit together. Paid orders require their own
-- payment-confirmation path and are deliberately excluded here.
create function public.emitir_entradas_gratis() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.estado = 'confirmada' and new.total = 0 then
    insert into public.entradas_digitales (reserva_id, numero)
    select new.id, numero from pg_catalog.generate_series(1, new.cantidad) as serie(numero)
    on conflict (reserva_id, numero) do nothing;
  end if;
  return new;
end;
$$;
create trigger emitir_entradas_gratis
after insert or update of estado on public.reservas
for each row execute function public.emitir_entradas_gratis();

insert into public.entradas_digitales (reserva_id, numero)
select r.id, serie.numero from public.reservas r
join public.anuncios a on a.id = r.anuncio_id
cross join lateral pg_catalog.generate_series(1, r.cantidad) as serie(numero)
where r.estado = 'confirmada' and r.total = 0 and a.fecha_inicio > now();

create function public.impedir_cancelacion_entrada_usada() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.estado in ('cancelada', 'rechazada') and old.estado is distinct from new.estado
     and exists (select 1 from public.entradas_digitales where reserva_id = old.id and utilizada_en is not null) then
    raise exception 'La reserva ya tiene entradas utilizadas.';
  end if;
  return new;
end;
$$;
create trigger impedir_cancelacion_entrada_usada
before update of estado on public.reservas
for each row execute function public.impedir_cancelacion_entrada_usada();

create function public.mis_entradas() returns table(
  codigo uuid, reserva_id uuid, numero integer, evento text, titular text,
  fecha_inicio timestamptz, lugar text, estado text
)
language sql stable security definer set search_path = '' as $$
  select e.id, r.id, e.numero, a.titulo::text, p.nombre::text, a.fecha_inicio,
         pg_catalog.concat_ws(' · ', a.direccion, a.zona, a.municipio),
         case when e.utilizada_en is not null then 'Utilizada'
              when r.estado not in ('confirmada','completada') or a.estado <> 'publicado' then 'No válida'
              else 'Válida' end
  from public.entradas_digitales e
  join public.reservas r on r.id = e.reserva_id
  join public.anuncios a on a.id = r.anuncio_id
  join public.perfiles p on p.id = r.cliente_id
  where r.cliente_id = auth.uid()
  order by a.fecha_inicio desc, e.numero;
$$;

create function public.validar_entrada(evento uuid, codigo uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  reserva uuid;
  fecha timestamptz;
begin
  if auth.uid() is null then raise exception 'Inicia sesión.'; end if;
  select r.id into reserva
  from public.reservas r
  join public.entradas_digitales e on e.reserva_id = r.id
  join public.anuncios a on a.id = r.anuncio_id
  where e.id = codigo and a.id = evento and a.anunciante_id = auth.uid()
    and a.estado = 'publicado' and r.estado in ('confirmada','completada')
  for update of r, a;
  if reserva is null then raise exception 'Entrada no válida para este evento.'; end if;

  update public.entradas_digitales
  set utilizada_en = pg_catalog.clock_timestamp(), validada_por = auth.uid()
  where id = codigo and reserva_id = reserva and utilizada_en is null
  returning utilizada_en into fecha;
  if fecha is null then raise exception 'Esta entrada ya fue utilizada.'; end if;
  return fecha;
end;
$$;

revoke all on function public.emitir_entradas_gratis(), public.impedir_cancelacion_entrada_usada(),
  public.mis_entradas(), public.validar_entrada(uuid,uuid) from public, anon, authenticated;
grant execute on function public.mis_entradas(), public.validar_entrada(uuid,uuid) to authenticated;
commit;
