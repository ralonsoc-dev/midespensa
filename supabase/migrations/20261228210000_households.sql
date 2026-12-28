-- Fase 1: perfiles, hogares, miembros, invitaciones y preferencias.
-- Los errores de negocio se lanzan con un código corto que el frontend traduce.

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  timezone text not null default 'Europe/Madrid',
  expiry_warning_days smallint not null default 3 check (expiry_warning_days between 0 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  last_household_id uuid references public.households (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_last_household_idx on public.profiles (last_household_id);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user_idx on public.household_members (user_id);

create table public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  token_hash text not null unique,
  email text check (email = lower(btrim(email)) and email like '%_@_%'),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index household_invitations_household_idx on public.household_invitations (household_id);
create index household_invitations_accepted_by_idx on public.household_invitations (accepted_by);
create index household_invitations_created_by_idx on public.household_invitations (created_by);

create table public.user_food_preferences (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  user_id uuid not null default auth.uid(),
  kind text not null check (kind in ('allergy', 'intolerance', 'diet', 'dislike')),
  allergen_code text check (allergen_code in (
    'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soybeans', 'milk', 'nuts',
    'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs')),
  value text check (char_length(btrim(value)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (household_id, user_id)
    references public.household_members (household_id, user_id) on delete cascade,
  -- O un alérgeno de la lista (solo alergias e intolerancias) o texto libre, nunca ambos.
  check (num_nonnulls(allergen_code, value) = 1),
  check (allergen_code is null or kind in ('allergy', 'intolerance')),
  unique nulls not distinct (household_id, user_id, kind, allergen_code, value)
);

-- updated_at -----------------------------------------------------------------

create trigger set_updated_at before update on public.households
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.household_members
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.household_invitations
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.user_food_preferences
  for each row execute function private.set_updated_at();

-- Perfil automático ----------------------------------------------------------

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    -- No se recurre al correo: lo verían las demás personas del hogar.
    coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 60), ''), 'Sin nombre')
  );
  return new;
end;
$$;

create trigger create_profile after insert on auth.users
  for each row execute function private.handle_new_user();

-- Integridad de la pertenencia -----------------------------------------------

create function private.after_member_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set last_household_id = null
  where id = old.user_id and last_household_id = old.household_id;
  return null;
end;
$$;

create trigger clear_last_household after delete on public.household_members
  for each row execute function private.after_member_removed();

create function private.ensure_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.households where id = old.household_id)
    and not exists (
      select 1 from public.household_members
      where household_id = old.household_id and role = 'owner')
  then
    raise exception 'last_owner';
  end if;
  return null;
end;
$$;

-- Se comprueba al final de la transacción para permitir traspasos y borrados en cascada.
create constraint trigger household_keeps_owner
  after update or delete on public.household_members
  deferrable initially deferred
  for each row execute function private.ensure_owner();

-- Funciones para las políticas -----------------------------------------------

create function private.my_household_ids()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select household_id from public.household_members where user_id = (select auth.uid());
$$;

create function private.my_owned_household_ids()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select household_id from public.household_members
  where user_id = (select auth.uid()) and role = 'owner';
$$;

create function private.my_housemate_ids()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select user_id from public.household_members
  where household_id in (select private.my_household_ids());
$$;

grant execute on function
  private.my_household_ids(), private.my_owned_household_ids(), private.my_housemate_ids()
  to authenticated;

-- RLS ------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invitations enable row level security;
alter table public.user_food_preferences enable row level security;

grant select, update (display_name, last_household_id) on public.profiles to authenticated;
create policy "leer perfiles propios y del hogar" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or id in (select private.my_housemate_ids()));
create policy "editar el perfil propio" on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and (last_household_id is null or last_household_id in (select private.my_household_ids()))
  );

grant select, update (name, expiry_warning_days), delete on public.households to authenticated;
create policy "leer hogares propios" on public.households for select to authenticated
  using (id in (select private.my_household_ids()));
create policy "editar hogares en propiedad" on public.households for update to authenticated
  using (id in (select private.my_owned_household_ids()))
  with check (id in (select private.my_owned_household_ids()));
create policy "eliminar hogares en propiedad" on public.households for delete to authenticated
  using (id in (select private.my_owned_household_ids()));

grant select on public.household_members to authenticated;
create policy "leer miembros del hogar" on public.household_members for select to authenticated
  using (household_id in (select private.my_household_ids()));

-- Sin token_hash: ni siquiera quien es propietario necesita leerlo.
grant select (id, household_id, email, expires_at, accepted_at, accepted_by, revoked_at,
  created_by, created_at, updated_at) on public.household_invitations to authenticated;
create policy "leer invitaciones en propiedad" on public.household_invitations
  for select to authenticated
  using (household_id in (select private.my_owned_household_ids()));

grant select, delete, insert (household_id, kind, allergen_code, value)
  on public.user_food_preferences to authenticated;
create policy "leer preferencias del hogar" on public.user_food_preferences
  for select to authenticated
  using (household_id in (select private.my_household_ids()));
create policy "añadir preferencias propias" on public.user_food_preferences
  for insert to authenticated
  with check (
    user_id = (select auth.uid()) and household_id in (select private.my_household_ids()));
create policy "borrar preferencias propias" on public.user_food_preferences
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Operaciones ----------------------------------------------------------------

/* Bloquea el hogar y exige que quien llama sea propietario. */
create function private.lock_as_owner(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.households where id = p_household_id for update;
  if not exists (
    select 1 from public.household_members
    where household_id = p_household_id and user_id = auth.uid() and role = 'owner')
  then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end;
$$;

create function public.create_household(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  insert into public.households (name) values (btrim(p_name)) returning id into v_id;
  insert into public.household_members (household_id, user_id, role)
  values (v_id, auth.uid(), 'owner');
  update public.profiles set last_household_id = v_id where id = auth.uid();
  return v_id;
end;
$$;

create function public.create_invitation(p_household_id uuid, p_email text default null)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  perform private.lock_as_owner(p_household_id);
  return query
  insert into public.household_invitations as i
    (household_id, token_hash, email, expires_at, created_by)
  values (
    p_household_id,
    encode(sha256(convert_to(v_token, 'UTF8')), 'hex'),
    nullif(lower(btrim(p_email)), ''),
    now() + interval '7 days',
    auth.uid()
  )
  returning i.id, v_token, i.expires_at;
end;
$$;

create function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household uuid;
begin
  select household_id into v_household
  from public.household_invitations where id = p_invitation_id;
  -- También falla si no existe, sin distinguir los dos casos.
  perform private.lock_as_owner(v_household);
  update public.household_invitations set revoked_at = now()
  where id = p_invitation_id and accepted_at is null and revoked_at is null;
end;
$$;

create function private.invitation_problem(p_invitation public.household_invitations)
returns text
language sql stable security definer
set search_path = ''
as $$
  select case
    when p_invitation.id is null or p_invitation.revoked_at is not null then 'invitation_invalid'
    when p_invitation.accepted_at is not null then 'invitation_used'
    when p_invitation.expires_at <= now() then 'invitation_expired'
    when p_invitation.email is not null and not exists (
      select 1 from auth.users u
      where u.id = auth.uid() and lower(u.email) = p_invitation.email
        and u.email_confirmed_at is not null) then 'invitation_other_email'
  end;
$$;

create function public.preview_invitation(p_token text)
returns table (household_name text, already_member boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitation public.household_invitations;
  v_member boolean;
  v_problem text;
begin
  select * into v_invitation from public.household_invitations
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  v_member := v_invitation.household_id in (select private.my_household_ids());
  v_problem := private.invitation_problem(v_invitation);
  if v_problem is not null and v_member is not true then
    raise exception '%', v_problem;
  end if;
  return query select h.name, v_member from public.households h
    where h.id = v_invitation.household_id;
end;
$$;

create function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitation public.household_invitations;
  v_problem text;
begin
  if auth.uid() is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into v_invitation from public.household_invitations
  where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  for update;

  -- Repetir la petición o abrir el enlace siendo ya miembro no gasta la invitación.
  if v_invitation.household_id not in (select private.my_household_ids())
    or v_invitation.id is null
  then
    v_problem := private.invitation_problem(v_invitation);
    if v_problem is not null then
      raise exception '%', v_problem;
    end if;
    insert into public.household_members (household_id, user_id, role)
    values (v_invitation.household_id, auth.uid(), 'member');
    update public.household_invitations set accepted_at = now(), accepted_by = auth.uid()
    where id = v_invitation.id;
  end if;

  update public.profiles set last_household_id = v_invitation.household_id
  where id = auth.uid();
  return v_invitation.household_id;
end;
$$;

create function public.change_member_role(p_household_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_as_owner(p_household_id);
  update public.household_members set role = p_role
  where household_id = p_household_id and user_id = p_user_id;
  if not found then
    raise exception 'member_not_found';
  end if;
  set constraints public.household_keeps_owner immediate;
end;
$$;

create function public.remove_member(p_household_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_as_owner(p_household_id);
  delete from public.household_members
  where household_id = p_household_id and user_id = p_user_id;
  set constraints public.household_keeps_owner immediate;
end;
$$;

create function public.leave_household(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.households where id = p_household_id for update;
  delete from public.household_members
  where household_id = p_household_id and user_id = auth.uid();
  set constraints public.household_keeps_owner immediate;
end;
$$;

create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- Mismo bloqueo que el resto de operaciones, en orden estable para evitar interbloqueos.
  perform 1 from public.households
  where id in (select private.my_household_ids()) order by id for update;
  delete from auth.users where id = auth.uid();
  set constraints public.household_keeps_owner immediate;
end;
$$;

grant execute on function
  public.create_household(text),
  public.create_invitation(uuid, text),
  public.revoke_invitation(uuid),
  public.preview_invitation(text),
  public.accept_invitation(text),
  public.change_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid),
  public.leave_household(uuid),
  public.delete_account()
  to authenticated;
