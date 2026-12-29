-- MotoRoutes · quedadas: "Quitar de mi lista" en una quedada cancelada.
-- Ejecútalo en SQL Editor después de 20261208120100_group_rides_cron.sql.
--
-- Cualquier miembro, también quien la creó, puede salir de una quedada
-- cancelada para no verla más. En una activa, el creador sigue sin poder
-- salirse (la cancela). La quedada se borra igualmente 7 días después de cancelarla.

create or replace function public.leave_group_ride(ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.require_user();
begin
  if not private.is_group_ride_member(ride) then
    raise exception 'not_found';
  end if;
  if exists (
    select 1 from public.group_rides
    where id = ride and creator_id = caller and cancelled_at is null
  ) then
    raise exception 'creator_cannot_leave';
  end if;
  delete from public.group_ride_members where ride_id = ride and user_id = caller;
end;
$$;

revoke all on function public.leave_group_ride(uuid) from public, anon;
grant execute on function public.leave_group_ride(uuid) to authenticated;
