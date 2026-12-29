-- MotoRoutes · fase B: borrado automático de quedadas pasadas.
-- Antes: activa pg_cron en el panel (Database → Extensions → pg_cron).
-- Después ejecuta esto en SQL Editor, tras 20261208120000_group_rides.sql.
--
-- Cada día a las 03:17 (hora UTC) se borran del servidor:
-- - las quedadas 30 días después de su fecha;
-- - las canceladas 7 días después de cancelarlas;
-- - los intentos fallidos de código de más de un día.
-- Sus miembros y respuestas se borran con ellas (en cascada).

create function private.purge_group_rides()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.group_rides
  where starts_at < now() - interval '30 days'
     or (cancelled_at is not null and cancelled_at < now() - interval '7 days');
  delete from private.group_ride_join_attempts
  where attempted_at < now() - interval '1 day';
$$;

revoke all on function private.purge_group_rides() from public;

-- Con el mismo nombre, volver a ejecutarlo actualiza la tarea en vez de duplicarla.
select cron.schedule('motoroutes-purge-group-rides', '17 3 * * *', $$select private.purge_group_rides()$$);
