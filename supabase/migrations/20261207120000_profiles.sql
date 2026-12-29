-- MotoRoutes · fase A de cuentas (P3.1): perfiles para las quedadas.
-- Ejecútalo una vez en el panel de Supabase: SQL Editor → New query → pegar → Run.
--
-- Solo se guarda lo mínimo: el id del usuario (el de Supabase Auth, que se
-- crea al iniciar sesión con Apple) y el nombre visible. Nada de rodadas,
-- rutas, motos ni ubicaciones.

create table public.profiles (
  -- Al borrar la cuenta (auth.users), su perfil se borra con ella.
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (char_length(btrim(display_name)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Nombre visible de cada cuenta de MotoRoutes, solo para las quedadas.';

-- Row Level Security desde el principio: sin políticas, nadie lee ni escribe nada.
alter table public.profiles enable row level security;

-- Permisos de tabla: los anónimos no tocan nada; los usuarios con sesión solo
-- pueden crear su fila y cambiar el nombre (ni el id ni las fechas).
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant insert (id, display_name) on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;

-- Cada uno ve, crea y modifica solo su perfil. Cuando existan las quedadas,
-- otra política dejará ver el nombre de quienes comparten una quedada.
-- Borrar no se permite desde la app: la cuenta se borra con la función
-- delete-account, y el perfil se va en cascada.
create policy "profiles: cada uno lee el suyo"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: cada uno crea el suyo"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles: cada uno cambia el suyo"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- updated_at al día en cada cambio.
create function public.profiles_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.profiles_set_updated_at();
