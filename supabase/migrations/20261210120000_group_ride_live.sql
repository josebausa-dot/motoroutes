-- MotoRoutes · fase C: salida en grupo en directo.
-- Ejecútalo en SQL Editor después de 20261209120000_leave_cancelled_group_ride.sql.
-- Después, en el panel: Realtime → Settings → desactiva "Allow public access",
-- para que todos los canales sean privados y pasen por estas políticas.
--
-- Las posiciones viajan por Supabase Realtime Broadcast en el canal privado
-- "group-ride:<id de la quedada>". Broadcast solo retransmite: no guarda las
-- posiciones (Realtime comprueba la política y deshace la escritura).
--
-- Pueden enviar y recibir en ese canal solo los miembros que han dicho VOY,
-- si la quedada no está cancelada y desde 2 horas antes hasta 12 horas
-- después de la hora de salida. La app también deja de enviar al pausar,
-- terminar o salir del grupo; esto es el límite que impone el servidor.

-- El id de la quedada de un canal "group-ride:<uuid>", o null.
create function private.group_ride_from_topic(topic text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when topic ~ '^group-ride:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then substr(topic, 12)::uuid
  end
$$;

-- ¿Puede quien llama compartir y ver posiciones en este canal ahora?
create function private.can_share_group_ride_live(topic text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_rides r
    join public.group_ride_members m on m.ride_id = r.id
    where r.id = private.group_ride_from_topic(topic)
      and m.user_id = (select auth.uid())
      and m.response = 'going'
      and r.cancelled_at is null
      and now() between r.starts_at - interval '2 hours' and r.starts_at + interval '12 hours'
  )
$$;

revoke all on function private.group_ride_from_topic(text) from public;
revoke all on function private.can_share_group_ride_live(text) from public;
grant execute on function private.group_ride_from_topic(text) to authenticated;
grant execute on function private.can_share_group_ride_live(text) to authenticated;

create policy "group ride live: reciben los que van"
  on realtime.messages for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and private.can_share_group_ride_live((select realtime.topic()))
  );

create policy "group ride live: envían los que van"
  on realtime.messages for insert to authenticated
  with check (
    realtime.messages.extension = 'broadcast'
    and private.can_share_group_ride_live((select realtime.topic()))
  );
