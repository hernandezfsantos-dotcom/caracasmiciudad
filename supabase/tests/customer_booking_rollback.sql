-- Synthetic integration test on PostgreSQL. All users, events and notices roll back.
-- Run as the project DB administrator; not a test of identity verification.
begin;
set local statement_timeout='15s';
do $$
declare
 customer uuid := 'b1122300-0000-4000-8000-000000000001';
 organizer uuid := 'b1122300-0000-4000-8000-000000000002';
 outside_user uuid := 'b1122300-0000-4000-8000-000000000003';
 a1 uuid := 'b1122300-0000-4000-8000-000000000011';
 a2 uuid := 'b1122300-0000-4000-8000-000000000012';
 a3 uuid := 'b1122300-0000-4000-8000-000000000013';
 r1 uuid; r2 uuid; r3 uuid; t1 text; t2 text; n bigint;
begin
 insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data) values
 (customer,'booking-fixture-client-261223@example.invalid','{}','{"nombre":"Prueba Reserva QA"}'),
 (organizer,'booking-fixture-host-261223@example.invalid','{}','{"nombre":"Organizador QA"}'),
 (outside_user,'booking-fixture-other-261223@example.invalid','{}','{"nombre":"Segunda cuenta QA"}');
 insert into public.anuncios(id,anunciante_id,titulo,descripcion,categoria,municipio,zona,estado,fecha_inicio,fecha_fin,precio,cupos,cancelacion_permitida,cancelacion_hasta)
 values (a1,organizer,'QA Entrada','No publicar','Música','Libertador','Centro','publicado',now()+interval '60 minutes',now()+interval '3 hours',0,1,true,null),
        (a2,organizer,'QA Cancelación','No publicar','Música','Libertador','Centro','publicado',now()+interval '3 hours',now()+interval '4 hours',0,2,true,null),
        (a3,organizer,'QA Plazo','No publicar','Música','Libertador','Centro','publicado',now()+interval '4 hours',now()+interval '5 hours',0,1,true,now()-interval '1 minute');
 perform set_config('request.jwt.claim.sub',customer::text,true);
 r1:=public.pedir_reserva(a1,1);
 if r1 is null or public.pedir_reserva(a1,1) is distinct from r1 then raise exception 'Reserva/reintento no idempotente'; end if;
 if not exists (select 1 from public.minhas_reservas() x where x->>'id'=r1::text and x->>'estado'='confirmada') then raise exception 'Reserva no confirmada'; end if;
 if (select libres from public.cupos_disponibles(array[a1]))<>0 then raise exception 'Cupos no descontados'; end if;

 perform set_config('request.jwt.claim.sub',outside_user::text,true);
 begin
  perform public.pedir_reserva(a1,1); raise exception 'QA no bloqueó cupo' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm<>'Ya no hay suficientes plazas.' then raise; end if;
 end;
 if exists (select 1 from public.minhas_reservas() x where x->>'id'=r1::text) then raise exception 'La reserva no quedó privada'; end if;
 perform set_config('request.jwt.claim.sub',customer::text,true);
 t1:=public.mv_ticket(r1)->>'token';
 if t1 is null or t1 is distinct from (public.mv_ticket(r1)->>'token') then raise exception 'El código no es persistente'; end if;
 insert into public.favoritos(usuario_id,anuncio_id) values(customer,a1);
 if not exists (select 1 from public.favoritos where usuario_id=customer and anuncio_id=a1) then raise exception 'Favorito no persistió'; end if;
 delete from public.favoritos where usuario_id=customer and anuncio_id=a1;
 r2:=public.pedir_reserva(a2,2);
 t2:=public.mv_ticket(r2)->>'token';
 if t2 is null or t2=t1 then raise exception 'El código no es único'; end if;
 perform public.gestionar_reserva(r2,'cancelada');
 if (select libres from public.cupos_disponibles(array[a2]))<>2 then raise exception 'Cupos no restaurados'; end if;
 if not exists (select 1 from public.notificaciones where usuario_id=customer and mensaje like 'Reserva cancelada · QA Cancelación%') then raise exception 'Sin aviso de cancelación'; end if;

 r3:=public.pedir_reserva(a3,1);
 begin
  perform public.gestionar_reserva(r3,'cancelada'); raise exception 'QA no protegió plazo' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm<>'Ya cerró el plazo para cancelar esta reserva.' then raise; end if;
 end;

 perform set_config('request.jwt.claim.sub','',true);
 update public.anuncios set fecha_inicio=fecha_inicio+interval '10 minutes' where id=a1;
 perform mv_private.send_customer_reservation_reminders();
 perform mv_private.send_customer_reservation_reminders();
 select count(*) into n from public.notificaciones where usuario_id=customer and mensaje like 'Recordatorio · QA Entrada%';
 if n<>1 then raise exception 'Recordatorio ausente o duplicado'; end if;
 if not exists (select 1 from public.notificaciones where usuario_id=customer and mensaje like 'Cambio de horario · QA Entrada%') then raise exception 'Sin aviso de cambio de horario'; end if;
 if not exists (select 1 from public.notificaciones where usuario_id=customer and mensaje like 'Reserva confirmada · QA Entrada%' and not leida) then raise exception 'Sin aviso no leído de confirmación'; end if;
 perform set_config('request.jwt.claim.sub',organizer::text,true);
 if (public.mv_redeem(t1)->>'validada') is distinct from 'true' then raise exception 'Entrada no validada'; end if;
 begin
  perform public.mv_redeem(t1); raise exception 'QA aceptó entrada usada' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm<>'Esta entrada ya fue utilizada.' then raise; end if;
 end;
 begin
  perform public.mv_redeem(t2); raise exception 'QA aceptó entrada cancelada' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm<>'Entrada no disponible.' then raise; end if;
 end;
end $$;
select 'pass: confirm, retry, capacity, own history, favorites, unique stable ticket, cancellation, deadline, notices, one-use redemption' as qa_result;
rollback;
