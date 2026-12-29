-- MotoRoutes · salida en grupo (tanda 2): punto de reagrupamiento.
-- Ejecútalo en SQL Editor después de 20261219120000_delete_group_ride.sql
-- (SQL Editor → New query → pegar → Run). Antes de probar la build que lo usa.
--
-- - Un único punto por quedada, que puede ir vacío: latitud, longitud y cuándo
--   se marcó. Las tres columnas van vacías o llenas a la vez.
-- - Solo lo marca, cambia o quita quien creó la quedada (auth.uid() = creator_id),
--   con la quedada sin cancelar y todavía en su ventana (hasta 12 horas después
--   de la salida, como la salida en grupo).
-- - Las tablas siguen siendo de solo lectura: se escribe con
--   set_group_ride_regroup. Los miembros lo leen como el resto de la quedada (RLS).
-- - Las versiones anteriores de la app no piden estas columnas y siguen igual.
-- - Al marcarlo, la app envía por el canal de la salida en grupo un evento
--   "regroup" sin datos; los demás vuelven a leer la quedada del servidor.
--   Broadcast no guarda nada.
-- - La limpieza nocturna no cambia: el punto se borra con su quedada.

alter table public.group_rides
  add column regroup_latitude double precision
    check (regroup_latitude is null or regroup_latitude between -90 and 90),
  add column regroup_longitude double precision
    check (regroup_longitude is null or regroup_longitude between -180 and 180),
  add column regroup_set_at timestamptz,
  add constraint group_rides_regroup_complete check (
    (regroup_latitude is null) = (regroup_longitude is null)
    and (regroup_latitude is null) = (regroup_set_at is null)
  );

comment on column public.group_rides.regroup_latitude is
  'Punto de reagrupamiento que marca quien creó la quedada (vacío si no hay).';

-- Marca o cambia el punto (latitud y longitud) o lo quita (las dos vacías).
create or replace function public.set_group_ride_regroup(
  ride uuid,
  latitude double precision,
  longitude double precision
)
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
  if (latitude is null) <> (longitude is null)
    or (latitude is not null and (latitude not between -90 and 90 or longitude not between -180 and 180)) then
    raise exception 'invalid_regroup';
  end if;

  select * into current_ride from public.group_rides where id = ride for update;
  if not found or not private.is_group_ride_member(ride) then
    raise exception 'not_found';
  end if;
  if current_ride.creator_id <> caller then
    raise exception 'not_creator';
  end if;
  if current_ride.cancelled_at is not null then
    raise exception 'cancelled';
  end if;
  if current_ride.starts_at <= private.upcoming_since() then
    raise exception 'ride_over';
  end if;

  update public.group_rides
  set regroup_latitude = round(latitude::numeric, 5)::double precision,
      regroup_longitude = round(longitude::numeric, 5)::double precision,
      regroup_set_at = case when latitude is null then null else now() end
  where id = ride;
end;
$$;

revoke all on function public.set_group_ride_regroup(uuid, double precision, double precision) from public, anon;
grant execute on function public.set_group_ride_regroup(uuid, double precision, double precision) to authenticated;
