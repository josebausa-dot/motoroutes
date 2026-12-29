-- MotoRoutes · quedadas: el organizador puede BORRAR una quedada pasada o cancelada.
-- Ejecútalo en SQL Editor después de 20261210120000_group_ride_live.sql
-- (SQL Editor → New query → pegar → Run). Antes de publicar la build que lo usa.
--
-- - Solo quien la creó (auth.uid() = creator_id).
-- - Solo si está cancelada o han pasado 4 horas desde su hora de salida (la
--   app la muestra entonces en PASADAS). Una próxima se cancela primero, para
--   que los demás la vean cancelada en vez de desaparecer sin más.
-- - Se borra para todos: sus miembros y respuestas van en cascada.
-- - El participante no necesita nada nuevo: «Quitar de mi lista» usa
--   leave_group_ride, que ya se lo permite.
-- - La limpieza nocturna (private.purge_group_rides, pg_cron) no cambia: sigue
--   borrando las quedadas 30 días después de su fecha y las canceladas a los 7.

create or replace function public.delete_group_ride(ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  current_ride public.group_rides;
begin
  if caller is null then
    raise exception 'not_signed_in';
  end if;

  select * into current_ride from public.group_rides where id = ride for update;
  if not found then
    raise exception 'not_found';
  end if;
  if current_ride.creator_id <> caller then
    raise exception 'not_creator';
  end if;
  if current_ride.cancelled_at is null and current_ride.starts_at > now() - interval '4 hours' then
    raise exception 'not_past';
  end if;

  delete from public.group_rides where id = ride;
end;
$$;

revoke all on function public.delete_group_ride(uuid) from public, anon;
grant execute on function public.delete_group_ride(uuid) to authenticated;
