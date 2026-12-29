-- Fase 3: recetas con ingredientes, pasos, favoritos y fotos privadas.

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (char_length(description) between 1 and 2000),
  -- La ruta empieza por hogar y receta: no puede apuntar a la foto de otra.
  photo_path text check (starts_with(photo_path, household_id::text || '/' || id::text || '/')),
  servings smallint not null check (servings between 1 and 100),
  prep_minutes smallint check (prep_minutes between 0 and 2880),
  cook_minutes smallint check (cook_minutes between 0 and 2880),
  tags text[] not null default '{}'
    check (cardinality(tags) <= 20 and char_length(array_to_string(tags, '')) <= 600),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id)
);
create index recipes_tags_idx on public.recipes using gin (tags);
create index recipes_created_by_idx on public.recipes (created_by);
create trigger set_updated_at before update on public.recipes
  for each row execute function private.set_updated_at();

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  recipe_id uuid not null,
  product_id uuid not null,
  quantity numeric(14, 3) check (quantity > 0 and quantity <> 'NaN'),
  unit_code text references public.units (code),
  is_optional boolean not null default false,
  note text check (char_length(note) between 1 and 120),
  position smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (recipe_id, position),
  foreign key (household_id, recipe_id)
    references public.recipes (household_id, id) on delete cascade,
  foreign key (household_id, product_id)
    references public.products (household_id, id) on delete cascade,
  -- Sin cantidad ni unidad significa «al gusto».
  check (num_nonnulls(quantity, unit_code) in (0, 2))
);
create index recipe_ingredients_recipe_idx on public.recipe_ingredients (household_id, recipe_id);
create index recipe_ingredients_product_idx on public.recipe_ingredients (household_id, product_id);
create index recipe_ingredients_unit_idx on public.recipe_ingredients (unit_code);
create trigger set_updated_at before update on public.recipe_ingredients
  for each row execute function private.set_updated_at();

create table public.recipe_steps (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  recipe_id uuid not null,
  position smallint not null,
  instruction text not null check (char_length(btrim(instruction)) between 1 and 2000),
  duration_minutes smallint check (duration_minutes between 1 and 2880),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (recipe_id, position),
  foreign key (household_id, recipe_id)
    references public.recipes (household_id, id) on delete cascade
);
create index recipe_steps_recipe_idx on public.recipe_steps (household_id, recipe_id);
create trigger set_updated_at before update on public.recipe_steps
  for each row execute function private.set_updated_at();

create table public.recipe_favorites (
  household_id uuid not null references public.households (id) on delete cascade,
  recipe_id uuid not null,
  user_id uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (recipe_id, user_id),
  foreign key (household_id, recipe_id)
    references public.recipes (household_id, id) on delete cascade,
  foreign key (household_id, user_id)
    references public.household_members (household_id, user_id) on delete cascade
);
create index recipe_favorites_recipe_idx on public.recipe_favorites (household_id, recipe_id);
create index recipe_favorites_member_idx on public.recipe_favorites (household_id, user_id);

-- RLS ------------------------------------------------------------------------

alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.recipe_steps enable row level security;
alter table public.recipe_favorites enable row level security;

-- Se escriben con save_recipe para que receta, ingredientes y pasos cambien a la vez.
grant select, delete on public.recipes to authenticated;
grant select on public.recipe_ingredients, public.recipe_steps to authenticated;
create policy "leer recetas del hogar" on public.recipes
  for select to authenticated using (household_id in (select private.my_household_ids()));
create policy "borrar recetas del hogar" on public.recipes
  for delete to authenticated using (household_id in (select private.my_household_ids()));
create policy "leer ingredientes del hogar" on public.recipe_ingredients
  for select to authenticated using (household_id in (select private.my_household_ids()));
create policy "leer pasos del hogar" on public.recipe_steps
  for select to authenticated using (household_id in (select private.my_household_ids()));

grant select, delete, insert (household_id, recipe_id) on public.recipe_favorites to authenticated;
create policy "leer favoritos propios" on public.recipe_favorites
  for select to authenticated using (user_id = (select auth.uid()));
create policy "añadir favoritos propios" on public.recipe_favorites
  for insert to authenticated with check (
    user_id = (select auth.uid()) and household_id in (select private.my_household_ids()));
create policy "quitar favoritos propios" on public.recipe_favorites
  for delete to authenticated using (user_id = (select auth.uid()));

-- Unidades de los ingredientes (RN-10) ---------------------------------------

/* Impide que un cambio en el producto deje ingredientes sin conversión posible. */
create function private.protect_recipe_units()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.recipe_ingredients i
    where i.household_id = new.household_id and i.product_id = new.id and i.unit_code is not null
      and private.convert_quantity(1, i.unit_code, new.base_unit_code,
        new.unit_weight_g, new.density_g_per_ml) is null)
  then
    raise exception 'equivalence_in_use';
  end if;
  return new;
end;
$$;

create trigger protect_recipe_units before update on public.products
  for each row
  when (old.base_unit_code <> new.base_unit_code
    or old.unit_weight_g is distinct from new.unit_weight_g
    or old.density_g_per_ml is distinct from new.density_g_per_ml)
  execute function private.protect_recipe_units();

/*
  Crea o sustituye una receta completa. El id lo genera el cliente: repetir la petición
  deja el mismo resultado, y permite subir la foto antes de guardar.
*/
create function public.save_recipe(p_household_id uuid, p_id uuid, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_household_id is null or p_household_id not in (select private.my_household_ids()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  insert into public.recipes as r (id, household_id, title, description, photo_path, servings,
    prep_minutes, cook_minutes, tags, created_by)
  values (
    p_id, p_household_id, btrim(p_data ->> 'title'), nullif(btrim(p_data ->> 'description'), ''),
    p_data ->> 'photo_path', (p_data ->> 'servings')::smallint,
    (p_data ->> 'prep_minutes')::smallint, (p_data ->> 'cook_minutes')::smallint,
    array(select distinct lower(btrim(tag))
      from jsonb_array_elements_text(coalesce(p_data -> 'tags', '[]')) as tag
      where btrim(tag) <> '' order by 1),
    auth.uid())
  on conflict (id) do update set title = excluded.title, description = excluded.description,
    photo_path = excluded.photo_path, servings = excluded.servings,
    prep_minutes = excluded.prep_minutes, cook_minutes = excluded.cook_minutes,
    tags = excluded.tags
  where r.household_id = p_household_id;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  -- Mientras se guarda, nadie puede quitar una equivalencia de estos productos.
  perform 1 from public.products
  where household_id = p_household_id and id in (
    select (i ->> 'product_id')::uuid
    from jsonb_array_elements(coalesce(p_data -> 'ingredients', '[]')) as i)
  order by id for share;

  delete from public.recipe_ingredients where recipe_id = p_id;
  insert into public.recipe_ingredients
    (household_id, recipe_id, product_id, quantity, unit_code, is_optional, note, position)
  select p_household_id, p_id, (i ->> 'product_id')::uuid, (i ->> 'quantity')::numeric,
    i ->> 'unit_code', coalesce((i ->> 'is_optional')::boolean, false),
    nullif(btrim(i ->> 'note'), ''), position
  from jsonb_array_elements(coalesce(p_data -> 'ingredients', '[]'))
    with ordinality as x (i, position);

  if exists (
    select 1 from public.recipe_ingredients i
    join public.products p on p.id = i.product_id
    where i.recipe_id = p_id and i.unit_code is not null
      and private.convert_quantity(1, i.unit_code, p.base_unit_code,
        p.unit_weight_g, p.density_g_per_ml) is null)
  then
    raise exception 'unit_not_convertible';
  end if;

  delete from public.recipe_steps where recipe_id = p_id;
  insert into public.recipe_steps
    (household_id, recipe_id, position, instruction, duration_minutes)
  select p_household_id, p_id, position, btrim(s ->> 'instruction'),
    (s ->> 'duration_minutes')::smallint
  from jsonb_array_elements(coalesce(p_data -> 'steps', '[]')) with ordinality as x (s, position);
end;
$$;

grant execute on function public.save_recipe(uuid, uuid, jsonb) to authenticated;

-- Fotos ----------------------------------------------------------------------

-- Llegan ya reducidas y convertidas a JPEG por la aplicación.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', false, 2097152, array['image/jpeg']);

/* La primera carpeta de la ruta es el hogar. */
create policy "ver fotos del hogar" on storage.objects for select to authenticated
  using (bucket_id = 'recipe-photos'
    and split_part(name, '/', 1) in (select id::text from private.my_household_ids() as id));
create policy "subir fotos al hogar" on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-photos'
    and split_part(name, '/', 1) in (select id::text from private.my_household_ids() as id));
create policy "borrar fotos del hogar" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-photos'
    and split_part(name, '/', 1) in (select id::text from private.my_household_ids() as id));
