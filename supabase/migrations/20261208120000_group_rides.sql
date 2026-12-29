-- MotoRoutes · fase B (P3.6): quedadas.
-- Ejecútalo después de 20261207120000_profiles.sql, en el panel de Supabase:
-- SQL Editor → New query → pegar → Run.
--
-- Qué se guarda: el nombre de la quedada, su fecha y hora, el punto de
-- encuentro (nombre y coordenadas), opcionalmente una ruta simplificada
-- (200 puntos como mucho, km y estilo), el código para invitar y quién se ha
-- unido con su respuesta. Nada de rodadas ni de la ubicación de nadie.
--
-- Seguridad:
-- - Las tablas solo se leen (con RLS: cada uno ve las quedadas de las que es
--   miembro y a sus compañeros). Toda escritura pasa por las funciones de
--   abajo, que comprueban quién llama, los límites y los permisos.
-- - Unirse solo es posible con el código (join_group_ride); no hay forma de
--   listar quedadas ajenas. 10 códigos fallidos por hora y persona como mucho.
-- - Límites: 30 miembros por quedada, 5 quedadas próximas creadas y 20 en las
--   que participar por persona.
-- - Al borrar la cuenta (auth.users → profiles) se borran en cascada sus
--   quedadas y su participación en las de otros.
-- - El borrado automático de quedadas pasadas está en 20261208120100_group_rides_cron.sql.

-- Funciones auxiliares fuera de la API pública (PostgREST solo expone "public").
create schema if not exists private;
grant usage on schema private to authenticated;

-- Una quedada cuenta como "próxima" hasta 12 horas después de su hora de salida.
create function private.upcoming_since()
returns timestamptz
language sql
stable
set search_path = ''
as $$ select now() - interval '12 hours' $$;

-- La línea de la ruta: [[lat, lon], …] con entre 2 y 200 puntos válidos.
create function private.is_valid_route_line(line jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(line) = 'array'
    and jsonb_array_length(line) between 2 and 200
    and not exists (
      select 1
      from jsonb_array_elements(line) as point
      where jsonb_typeof(point) <> 'array'
        or jsonb_array_length(point) <> 2
        or jsonb_typeof(point -> 0) <> 'number'
        or jsonb_typeof(point -> 1) <> 'number'
        or (point ->> 0)::double precision not between -90 and 90
        or (point ->> 1)::double precision not between -180 and 180
    )
$$;

create table public.group_rides (
  id uuid primary key default gen_random_uuid(),
  -- Al borrar la cuenta del creador (y con ella su perfil), su quedada se borra.
  creator_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  starts_at timestamptz not null,
  meeting_name text not null check (char_length(btrim(meeting_name)) between 1 and 80),
  meeting_latitude double precision not null check (meeting_latitude between -90 and 90),
  meeting_longitude double precision not null check (meeting_longitude between -180 and 180),
  route_line jsonb check (route_line is null or private.is_valid_route_line(route_line)),
  route_km numeric(6, 1) check (route_km is null or route_km between 0 and 5000),
  route_style text check (route_style is null or route_style in ('direct', 'balanced', 'curvy')),
  -- 6 caracteres sin los que se confunden al dictarlos (0/O, 1/I/L, 5/S, 8/B, Z).
  invite_code text not null unique check (invite_code ~ '^[ACDEFGHJKMNPQRTUVWXY234679]{6}$'),
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((route_line is null) = (route_km is null))
);

comment on table public.group_rides is
  'Quedadas de MotoRoutes. Solo las ven sus miembros; se borran solas 30 días después de su fecha (7 tras cancelarlas).';

create index group_rides_creator_idx on public.group_rides (creator_id);
create index group_rides_starts_at_idx on public.group_rides (starts_at);

create table public.group_ride_members (
  ride_id uuid not null references public.group_rides (id) on delete cascade,
  -- Al borrar la cuenta de un miembro, desaparece de todas las quedadas.
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- removed: el creador lo quitó; ya no ve la quedada ni puede volver a unirse.
  response text not null default 'pending' check (response in ('pending', 'going', 'not_going', 'removed')),
  joined_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (ride_id, user_id)
);

comment on table public.group_ride_members is
  'Quién se ha unido a cada quedada y si va. Solo lo ven los miembros de esa quedada.';

create index group_ride_members_user_idx on public.group_ride_members (user_id);

-- Códigos fallidos, para frenar a quien pruebe códigos al azar. Se borran a diario.
create table private.group_ride_join_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  attempted_at timestamptz not null default now()
);

create index group_ride_join_attempts_user_idx on private.group_ride_join_attempts (user_id, attempted_at);

-- Row Level Security: sin políticas de escritura, nadie escribe directamente.
alter table public.group_rides enable row level security;
alter table public.group_ride_members enable row level security;
alter table private.group_ride_join_attempts enable row level security;

revoke all on table public.group_rides from anon, authenticated;
revoke all on table public.group_ride_members from anon, authenticated;
revoke all on table private.group_ride_join_attempts from anon, authenticated;
grant select on table public.group_rides to authenticated;
grant select on table public.group_ride_members to authenticated;

-- ¿Es quien llama miembro (no quitado) de esta quedada? security definer: así
-- las políticas no se llaman a sí mismas al leer group_ride_members.
create function private.is_group_ride_member(ride uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_ride_members
    where ride_id = ride and user_id = (select auth.uid()) and response <> 'removed'
  )
$$;

-- ¿Comparte quien llama alguna quedada con esta persona? Para ver su nombre.
create function private.shares_group_ride(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_ride_members mine
    join public.group_ride_members theirs on theirs.ride_id = mine.ride_id
    where mine.user_id = (select auth.uid()) and mine.response <> 'removed'
      and theirs.user_id = other and theirs.response <> 'removed'
  )
$$;

revoke all on function private.is_group_ride_member(uuid) from public;
revoke all on function private.shares_group_ride(uuid) from public;
grant execute on function private.is_group_ride_member(uuid) to authenticated;
grant execute on function private.shares_group_ride(uuid) to authenticated;

create policy "group_rides: la ven sus miembros"
  on public.group_rides for select to authenticated
  using (private.is_group_ride_member(id));

create policy "group_ride_members: los ven los miembros de la quedada"
  on public.group_ride_members for select to authenticated
  using (response <> 'removed' and private.is_group_ride_member(ride_id));

-- Además de su propio perfil (fase A), cada uno ve el nombre de quienes comparten una quedada con él.
create policy "profiles: se ven los compañeros de quedada"
  on public.profiles for select to authenticated
  using (private.shares_group_ride(id));

-- updated_at al día (la función es de la fase A).
create trigger group_rides_set_updated_at
  before update on public.group_rides
  for each row execute function public.profiles_set_updated_at();

-- ── Funciones internas ────────────────────────────────────────────────────

create function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if caller is null then
    raise exception 'not_signed_in';
  end if;
  if not exists (select 1 from public.profiles where id = caller) then
    raise exception 'profile_missing';
  end if;
  return caller;
end;
$$;

-- Comprueba los datos de una quedada; lanza el error que la app traduce.
create function private.check_group_ride(
  ride_name text,
  starts timestamptz,
  meeting text,
  latitude double precision,
  longitude double precision,
  line jsonb,
  km numeric,
  style text
)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if ride_name is null or char_length(btrim(ride_name)) not between 1 and 60 then
    raise exception 'invalid_name';
  end if;
  if meeting is null or char_length(btrim(meeting)) not between 1 and 80
    or latitude is null or longitude is null
    or latitude not between -90 and 90 or longitude not between -180 and 180 then
    raise exception 'invalid_meeting';
  end if;
  if (line is null) <> (km is null)
    or (line is not null and not private.is_valid_route_line(line))
    or (km is not null and km not between 0 and 5000)
    or (style is not null and style not in ('direct', 'balanced', 'curvy')) then
    raise exception 'invalid_route';
  end if;
  if starts is null then
    raise exception 'invalid_date';
  end if;
end;
$$;

-- Quedadas próximas en las que participa (las creadas también cuentan).
create function private.upcoming_participation(person uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer
  from public.group_ride_members m
  join public.group_rides r on r.id = m.ride_id
  where m.user_id = person and m.response <> 'removed'
    and r.cancelled_at is null and r.starts_at > private.upcoming_since()
$$;

-- Un código nuevo: 6 caracteres de 26 posibles (unos 309 millones de combinaciones).
create function private.new_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ACDEFGHJKMNPQRTUVWXY234679';
  code text;
  bytes bytea;
begin
  for attempt in 1..20 loop
    -- gen_random_uuid es aleatorio criptográficamente; sus 6 primeros bytes son todos aleatorios.
    bytes := uuid_send(gen_random_uuid());
    code := '';
    for i in 0..5 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 26) + 1, 1);
    end loop;
    if not exists (select 1 from public.group_rides where invite_code = code) then
      return code;
    end if;
  end loop;
  raise exception 'server_busy';
end;
$$;

-- ── API: lo único que la app puede llamar para escribir ───────────────────

create function public.create_group_ride(
  ride_name text,
  starts timestamptz,
  meeting text,
  latitude double precision,
  longitude double precision,
  line jsonb default null,
  km numeric default null,
  style text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  ride uuid;
begin
  perform private.check_group_ride(ride_name, starts, meeting, latitude, longitude, line, km, style);
  if starts < now() - interval '5 minutes' or starts > now() + interval '1 year' then
    raise exception 'invalid_date';
  end if;
  -- Un candado por persona: dos creaciones a la vez no se saltan los límites.
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 0));
  if (select count(*) from public.group_rides
      where creator_id = caller and cancelled_at is null and starts_at > private.upcoming_since()) >= 5 then
    raise exception 'too_many_created';
  end if;
  if private.upcoming_participation(caller) >= 20 then
    raise exception 'too_many_joined';
  end if;

  insert into public.group_rides
    (creator_id, name, starts_at, meeting_name, meeting_latitude, meeting_longitude, route_line, route_km, route_style, invite_code)
  values
    (caller, btrim(ride_name), starts, btrim(meeting), latitude, longitude, line, round(km, 1), style, private.new_invite_code())
  returning id into ride;

  insert into public.group_ride_members (ride_id, user_id, response, responded_at)
  values (ride, caller, 'going', now());
  return ride;
end;
$$;

create function public.update_group_ride(
  ride uuid,
  ride_name text,
  starts timestamptz,
  meeting text,
  latitude double precision,
  longitude double precision,
  line jsonb default null,
  km numeric default null,
  style text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  current_ride public.group_rides;
begin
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
  perform private.check_group_ride(ride_name, starts, meeting, latitude, longitude, line, km, style);
  -- La hora puede quedarse como estaba aunque ya haya pasado; una nueva, no en el pasado.
  if (starts <> current_ride.starts_at and starts < now() - interval '5 minutes') or starts > now() + interval '1 year' then
    raise exception 'invalid_date';
  end if;

  update public.group_rides set
    name = btrim(ride_name),
    starts_at = starts,
    meeting_name = btrim(meeting),
    meeting_latitude = latitude,
    meeting_longitude = longitude,
    route_line = line,
    route_km = round(km, 1),
    route_style = style
  where id = ride;
end;
$$;

create function public.cancel_group_ride(ride uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  creator uuid;
begin
  select creator_id into creator from public.group_rides where id = ride for update;
  if not found or not private.is_group_ride_member(ride) then
    raise exception 'not_found';
  end if;
  if creator <> caller then
    raise exception 'not_creator';
  end if;
  update public.group_rides set cancelled_at = coalesce(cancelled_at, now()) where id = ride;
end;
$$;

-- Unirse con el código. Devuelve el id de la quedada, o null si el código no
-- vale (y lo cuenta como intento fallido; no se lanza error para no deshacerlo).
create function public.join_group_ride(code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  clean text := upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
  ride uuid;
  previous text;
begin
  if (select count(*) from private.group_ride_join_attempts
      where user_id = caller and attempted_at > now() - interval '1 hour') >= 10 then
    raise exception 'too_many_attempts';
  end if;

  select id into ride from public.group_rides
  where invite_code = clean and cancelled_at is null and starts_at > private.upcoming_since()
  for update;
  if not found then
    insert into private.group_ride_join_attempts (user_id) values (caller);
    return null;
  end if;

  select response into previous from public.group_ride_members where ride_id = ride and user_id = caller;
  if previous = 'removed' then
    raise exception 'removed';
  end if;
  if previous is not null then
    return ride;
  end if;

  if (select count(*) from public.group_ride_members where ride_id = ride and response <> 'removed') >= 30 then
    raise exception 'ride_full';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 0));
  if private.upcoming_participation(caller) >= 20 then
    raise exception 'too_many_joined';
  end if;

  insert into public.group_ride_members (ride_id, user_id) values (ride, caller);
  return ride;
end;
$$;

-- VOY / NO VOY.
create function public.respond_group_ride(ride uuid, answer text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.require_user();
begin
  if answer not in ('going', 'not_going') then
    raise exception 'invalid_response';
  end if;
  if not private.is_group_ride_member(ride) then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.group_rides where id = ride and cancelled_at is not null) then
    raise exception 'cancelled';
  end if;
  update public.group_ride_members set response = answer, responded_at = now()
  where ride_id = ride and user_id = caller;
end;
$$;

-- Salirse. El creador no se sale: cancela la quedada.
create function public.leave_group_ride(ride uuid)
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
  if exists (select 1 from public.group_rides where id = ride and creator_id = caller) then
    raise exception 'creator_cannot_leave';
  end if;
  delete from public.group_ride_members where ride_id = ride and user_id = caller;
end;
$$;

-- El creador quita a alguien: deja de ver la quedada y no puede volver con el código.
create function public.remove_group_ride_member(ride uuid, member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.require_user();
begin
  if not exists (select 1 from public.group_rides where id = ride and creator_id = caller) then
    raise exception 'not_creator';
  end if;
  if member = caller then
    raise exception 'creator_cannot_leave';
  end if;
  update public.group_ride_members set response = 'removed', responded_at = now()
  where ride_id = ride and user_id = member;
end;
$$;

-- Solo los usuarios con sesión pueden llamar a la API; las funciones internas, nadie desde fuera.
revoke all on function public.create_group_ride(text, timestamptz, text, double precision, double precision, jsonb, numeric, text) from public, anon;
revoke all on function public.update_group_ride(uuid, text, timestamptz, text, double precision, double precision, jsonb, numeric, text) from public, anon;
revoke all on function public.cancel_group_ride(uuid) from public, anon;
revoke all on function public.join_group_ride(text) from public, anon;
revoke all on function public.respond_group_ride(uuid, text) from public, anon;
revoke all on function public.leave_group_ride(uuid) from public, anon;
revoke all on function public.remove_group_ride_member(uuid, uuid) from public, anon;
grant execute on function public.create_group_ride(text, timestamptz, text, double precision, double precision, jsonb, numeric, text) to authenticated;
grant execute on function public.update_group_ride(uuid, text, timestamptz, text, double precision, double precision, jsonb, numeric, text) to authenticated;
grant execute on function public.cancel_group_ride(uuid) to authenticated;
grant execute on function public.join_group_ride(text) to authenticated;
grant execute on function public.respond_group_ride(uuid, text) to authenticated;
grant execute on function public.leave_group_ride(uuid) to authenticated;
grant execute on function public.remove_group_ride_member(uuid, uuid) to authenticated;

revoke all on function private.upcoming_since() from public;
revoke all on function private.is_valid_route_line(jsonb) from public;
revoke all on function private.require_user() from public;
revoke all on function private.check_group_ride(text, timestamptz, text, double precision, double precision, jsonb, numeric, text) from public;
revoke all on function private.upcoming_participation(uuid) from public;
revoke all on function private.new_invite_code() from public;
-- is_valid_route_line la usa la restricción de la tabla y upcoming_since las consultas de las funciones.
grant execute on function private.is_valid_route_line(jsonb) to authenticated;
