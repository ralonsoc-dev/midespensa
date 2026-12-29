-- Fase 2: unidades, categorías, ubicaciones y productos, con el catálogo inicial de cada hogar.

create table public.units (
  code text primary key,
  name text not null,
  dimension text not null check (dimension in ('mass', 'volume', 'count')),
  to_base_factor numeric(14, 6) not null check (to_base_factor > 0)
);

insert into public.units (code, name, dimension, to_base_factor) values
  ('g', 'Gramos', 'mass', 1),
  ('kg', 'Kilogramos', 'mass', 1000),
  ('ml', 'Mililitros', 'volume', 1),
  ('l', 'Litros', 'volume', 1000),
  ('tsp', 'Cucharaditas', 'volume', 5),
  ('tbsp', 'Cucharadas', 'volume', 15),
  ('cup', 'Tazas', 'volume', 250),
  ('unit', 'Unidades', 'count', 1);

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id)
);
create unique index product_categories_name_idx
  on public.product_categories (household_id, lower(btrim(name))) where archived_at is null;

create table public.storage_locations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  kind text not null check (kind in ('pantry', 'fridge', 'freezer', 'other')),
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id)
);
create unique index storage_locations_name_idx
  on public.storage_locations (household_id, lower(btrim(name))) where archived_at is null;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category_id uuid,
  base_unit_code text not null references public.units (code),
  display_unit_code text not null references public.units (code),
  min_stock numeric(14, 3) not null default 0 check (min_stock >= 0),
  tracks_inventory boolean not null default true,
  unit_weight_g numeric(14, 3) check (unit_weight_g > 0),
  density_g_per_ml numeric(8, 4) check (density_g_per_ml > 0),
  allergens text[] not null default '{}' check (allergens <@ array[
    'gluten', 'crustaceans', 'eggs', 'fish', 'peanuts', 'soybeans', 'milk', 'nuts',
    'celery', 'mustard', 'sesame', 'sulphites', 'lupin', 'molluscs']),
  default_location_id uuid,
  default_shelf_life_days smallint check (default_shelf_life_days between 0 and 3650),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  -- La clave compuesta impide usar categorías o ubicaciones de otro hogar.
  foreign key (household_id, category_id)
    references public.product_categories (household_id, id) on delete set null (category_id),
  foreign key (household_id, default_location_id)
    references public.storage_locations (household_id, id) on delete set null (default_location_id),
  -- La unidad base es g, ml o ud, y se muestra en una unidad de la misma magnitud.
  check ((base_unit_code, display_unit_code) in
    (('g', 'g'), ('g', 'kg'), ('ml', 'ml'), ('ml', 'l'), ('unit', 'unit')))
);
create unique index products_name_idx
  on public.products (household_id, lower(btrim(name))) where archived_at is null;
create index products_category_idx on public.products (household_id, category_id);
create index products_location_idx on public.products (household_id, default_location_id);

create trigger set_updated_at before update on public.product_categories
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.storage_locations
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.products
  for each row execute function private.set_updated_at();

-- Conversión (RN-08 y RN-09) -------------------------------------------------

/* Devuelve null si no se puede convertir. Entre magnitudes distintas pasa por gramos. */
create function private.convert_quantity(
  p_quantity numeric, p_from text, p_to text, p_unit_weight_g numeric, p_density numeric)
returns numeric
language sql stable
set search_path = ''
as $$
  select case
    when f.dimension = t.dimension then p_quantity * f.to_base_factor / t.to_base_factor
    else p_quantity * f.to_base_factor
      * case f.dimension when 'mass' then 1 when 'volume' then p_density else p_unit_weight_g end
      / t.to_base_factor
      / case t.dimension when 'mass' then 1 when 'volume' then p_density else p_unit_weight_g end
  end
  from public.units f, public.units t
  where f.code = p_from and t.code = p_to;
$$;

-- RLS ------------------------------------------------------------------------

alter table public.units enable row level security;
alter table public.product_categories enable row level security;
alter table public.storage_locations enable row level security;
alter table public.products enable row level security;

grant select on public.units to authenticated;
create policy "leer unidades" on public.units for select to authenticated using (true);

-- No se concede borrar: lo que ya no se usa se archiva.
grant select, insert (household_id, name, sort_order), update (name, sort_order, archived_at)
  on public.product_categories to authenticated;
create policy "leer categorías del hogar" on public.product_categories
  for select to authenticated using (household_id in (select private.my_household_ids()));
create policy "crear categorías del hogar" on public.product_categories
  for insert to authenticated with check (household_id in (select private.my_household_ids()));
create policy "editar categorías del hogar" on public.product_categories
  for update to authenticated using (household_id in (select private.my_household_ids()));

grant select, insert (household_id, name, kind, sort_order),
  update (name, kind, sort_order, archived_at)
  on public.storage_locations to authenticated;
create policy "leer ubicaciones del hogar" on public.storage_locations
  for select to authenticated using (household_id in (select private.my_household_ids()));
create policy "crear ubicaciones del hogar" on public.storage_locations
  for insert to authenticated with check (household_id in (select private.my_household_ids()));
create policy "editar ubicaciones del hogar" on public.storage_locations
  for update to authenticated using (household_id in (select private.my_household_ids()));

grant select,
  insert (household_id, name, category_id, base_unit_code, display_unit_code, min_stock,
    tracks_inventory, unit_weight_g, density_g_per_ml, allergens, default_location_id,
    default_shelf_life_days),
  update (name, category_id, base_unit_code, display_unit_code, min_stock,
    tracks_inventory, unit_weight_g, density_g_per_ml, allergens, default_location_id,
    default_shelf_life_days, archived_at)
  on public.products to authenticated;
create policy "leer productos del hogar" on public.products
  for select to authenticated using (household_id in (select private.my_household_ids()));
create policy "crear productos del hogar" on public.products
  for insert to authenticated with check (household_id in (select private.my_household_ids()));
create policy "editar productos del hogar" on public.products
  for update to authenticated using (household_id in (select private.my_household_ids()));

-- Orden ----------------------------------------------------------------------

/* Guardan el orden recibido de una vez. Se ejecutan con los permisos de quien llama. */
create function public.reorder_categories(p_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update public.product_categories c set sort_order = o.position
  from unnest(p_ids) with ordinality as o (id, position) where c.id = o.id;
$$;

create function public.reorder_locations(p_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update public.storage_locations l set sort_order = o.position
  from unnest(p_ids) with ordinality as o (id, position) where l.id = o.id;
$$;

grant execute on function public.reorder_categories(uuid[]), public.reorder_locations(uuid[])
  to authenticated;

-- Datos iniciales ------------------------------------------------------------

create function private.seed_household(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.storage_locations (household_id, name, kind, sort_order) values
    (p_household_id, 'Despensa', 'pantry', 1),
    (p_household_id, 'Nevera', 'fridge', 2),
    (p_household_id, 'Congelador', 'freezer', 3);

  insert into public.product_categories (household_id, name, sort_order)
  select p_household_id, c.name, c.position
  from unnest(array['Frutas y verduras', 'Carnes', 'Pescados', 'Lácteos y huevos', 'Panadería',
    'Despensa', 'Congelados', 'Bebidas', 'Limpieza e higiene', 'Otros'])
    with ordinality as c (name, position);

  -- Peso por unidad, densidad y duración son valores orientativos que cada hogar puede cambiar.
  insert into public.products (household_id, name, category_id, base_unit_code, display_unit_code,
    unit_weight_g, density_g_per_ml, allergens, default_location_id, default_shelf_life_days,
    tracks_inventory)
  select p_household_id, p.name, c.id, p.base, p.display, p.weight, p.density,
    p.allergens::text[], l.id, p.days, p.name <> 'Agua del grifo'
  from (values
    ('Aguacate', 'Frutas y verduras', 'unit', 'unit', 200, null, '{}', 'pantry', 5),
    ('Ajo (diente)', 'Frutas y verduras', 'unit', 'unit', 5, null, '{}', 'pantry', 30),
    ('Berenjena', 'Frutas y verduras', 'unit', 'unit', 300, null, '{}', 'fridge', 7),
    ('Brócoli', 'Frutas y verduras', 'g', 'g', 400, null, '{}', 'fridge', 5),
    ('Calabacín', 'Frutas y verduras', 'unit', 'unit', 300, null, '{}', 'fridge', 7),
    ('Cebolla', 'Frutas y verduras', 'unit', 'unit', 150, null, '{}', 'pantry', 30),
    ('Champiñones', 'Frutas y verduras', 'g', 'g', null, null, '{}', 'fridge', 5),
    ('Espinacas', 'Frutas y verduras', 'g', 'g', null, null, '{}', 'fridge', 4),
    ('Fresas', 'Frutas y verduras', 'g', 'g', null, null, '{}', 'fridge', 3),
    ('Judías verdes', 'Frutas y verduras', 'g', 'g', null, null, '{}', 'fridge', 6),
    ('Lechuga', 'Frutas y verduras', 'unit', 'unit', 400, null, '{}', 'fridge', 6),
    ('Limón', 'Frutas y verduras', 'unit', 'unit', 120, null, '{}', 'fridge', 21),
    ('Manzana', 'Frutas y verduras', 'unit', 'unit', 180, null, '{}', 'pantry', 14),
    ('Naranja', 'Frutas y verduras', 'unit', 'unit', 200, null, '{}', 'pantry', 14),
    ('Patata', 'Frutas y verduras', 'g', 'kg', 170, null, '{}', 'pantry', 30),
    ('Pepino', 'Frutas y verduras', 'unit', 'unit', 300, null, '{}', 'fridge', 7),
    ('Pera', 'Frutas y verduras', 'unit', 'unit', 170, null, '{}', 'pantry', 7),
    ('Pimiento rojo', 'Frutas y verduras', 'unit', 'unit', 200, null, '{}', 'fridge', 8),
    ('Pimiento verde', 'Frutas y verduras', 'unit', 'unit', 120, null, '{}', 'fridge', 8),
    ('Plátano', 'Frutas y verduras', 'unit', 'unit', 120, null, '{}', 'pantry', 5),
    ('Puerro', 'Frutas y verduras', 'unit', 'unit', 150, null, '{}', 'fridge', 10),
    ('Tomate', 'Frutas y verduras', 'unit', 'unit', 150, null, '{}', 'pantry', 6),
    ('Zanahoria', 'Frutas y verduras', 'unit', 'unit', 80, null, '{}', 'fridge', 21),
    ('Carne picada', 'Carnes', 'g', 'g', null, null, '{}', 'fridge', 2),
    ('Chorizo', 'Carnes', 'g', 'g', null, null, '{}', 'fridge', 30),
    ('Costillas de cerdo', 'Carnes', 'g', 'g', null, null, '{}', 'fridge', 3),
    ('Jamón cocido', 'Carnes', 'g', 'g', null, null, '{}', 'fridge', 7),
    ('Jamón serrano', 'Carnes', 'g', 'g', null, null, '{}', 'fridge', 15),
    ('Lomo de cerdo', 'Carnes', 'g', 'g', null, null, '{}', 'fridge', 3),
    ('Muslos de pollo', 'Carnes', 'g', 'g', null, null, '{}', 'fridge', 3),
    ('Pechuga de pollo', 'Carnes', 'g', 'g', null, null, '{}', 'fridge', 3),
    ('Ternera para guisar', 'Carnes', 'g', 'g', null, null, '{}', 'fridge', 3),
    ('Atún en lata', 'Pescados', 'g', 'g', null, null, '{fish}', 'pantry', 1000),
    ('Bacalao', 'Pescados', 'g', 'g', null, null, '{fish}', 'fridge', 2),
    ('Gambas', 'Pescados', 'g', 'g', null, null, '{crustaceans}', 'freezer', 180),
    ('Mejillones', 'Pescados', 'g', 'g', null, null, '{molluscs}', 'fridge', 2),
    ('Merluza', 'Pescados', 'g', 'g', null, null, '{fish}', 'fridge', 2),
    ('Salmón', 'Pescados', 'g', 'g', null, null, '{fish}', 'fridge', 2),
    ('Huevos', 'Lácteos y huevos', 'unit', 'unit', 55, null, '{eggs}', 'fridge', 21),
    ('Leche', 'Lácteos y huevos', 'ml', 'l', null, 1.03, '{milk}', 'pantry', 90),
    ('Mantequilla', 'Lácteos y huevos', 'g', 'g', null, 0.91, '{milk}', 'fridge', 60),
    ('Nata para cocinar', 'Lácteos y huevos', 'ml', 'ml', null, 1.01, '{milk}', 'fridge', 30),
    ('Queso curado', 'Lácteos y huevos', 'g', 'g', null, null, '{milk}', 'fridge', 45),
    ('Queso fresco', 'Lácteos y huevos', 'g', 'g', null, null, '{milk}', 'fridge', 10),
    ('Queso rallado', 'Lácteos y huevos', 'g', 'g', null, null, '{milk}', 'fridge', 30),
    ('Yogur natural', 'Lácteos y huevos', 'unit', 'unit', 125, null, '{milk}', 'fridge', 21),
    ('Pan de barra', 'Panadería', 'unit', 'unit', 250, null, '{gluten}', 'pantry', 2),
    ('Pan de molde', 'Panadería', 'g', 'g', 28, null, '{gluten}', 'pantry', 10),
    ('Pan rallado', 'Panadería', 'g', 'g', null, null, '{gluten}', 'pantry', 180),
    ('Aceite de girasol', 'Despensa', 'ml', 'l', null, 0.92, '{}', 'pantry', 365),
    ('Aceite de oliva', 'Despensa', 'ml', 'l', null, 0.92, '{}', 'pantry', 365),
    ('Aceitunas', 'Despensa', 'g', 'g', null, null, '{}', 'pantry', 365),
    ('Almendras', 'Despensa', 'g', 'g', null, null, '{nuts}', 'pantry', 180),
    ('Arroz', 'Despensa', 'g', 'kg', null, 0.85, '{}', 'pantry', 540),
    ('Azúcar', 'Despensa', 'g', 'kg', null, 0.85, '{}', 'pantry', 730),
    ('Cacao en polvo', 'Despensa', 'g', 'g', null, 0.5, '{}', 'pantry', 365),
    ('Café molido', 'Despensa', 'g', 'g', null, 0.4, '{}', 'pantry', 180),
    ('Caldo de pollo', 'Despensa', 'ml', 'l', null, 1, '{}', 'pantry', 365),
    ('Copos de avena', 'Despensa', 'g', 'g', null, 0.4, '{gluten}', 'pantry', 270),
    ('Garbanzos cocidos', 'Despensa', 'g', 'g', null, null, '{}', 'pantry', 730),
    ('Harina de trigo', 'Despensa', 'g', 'kg', null, 0.55, '{gluten}', 'pantry', 270),
    ('Lentejas', 'Despensa', 'g', 'g', null, 0.8, '{}', 'pantry', 540),
    ('Macarrones', 'Despensa', 'g', 'g', null, null, '{gluten}', 'pantry', 730),
    ('Mayonesa', 'Despensa', 'g', 'g', null, 0.95, '{eggs}', 'fridge', 60),
    ('Miel', 'Despensa', 'g', 'g', null, 1.4, '{}', 'pantry', 730),
    ('Mostaza', 'Despensa', 'g', 'g', null, 1.05, '{mustard}', 'fridge', 180),
    ('Orégano', 'Despensa', 'g', 'g', null, 0.2, '{}', 'pantry', 730),
    ('Pasta espagueti', 'Despensa', 'g', 'g', null, null, '{gluten}', 'pantry', 730),
    ('Pimentón', 'Despensa', 'g', 'g', null, 0.45, '{}', 'pantry', 540),
    ('Pimienta negra', 'Despensa', 'g', 'g', null, 0.5, '{}', 'pantry', 730),
    ('Sal', 'Despensa', 'g', 'kg', null, 1.2, '{}', 'pantry', 1825),
    ('Tomate triturado', 'Despensa', 'g', 'g', null, 1.03, '{}', 'pantry', 540),
    ('Vinagre', 'Despensa', 'ml', 'l', null, 1.01, '{sulphites}', 'pantry', 730),
    ('Guisantes congelados', 'Congelados', 'g', 'g', null, null, '{}', 'freezer', 365),
    ('Pizza congelada', 'Congelados', 'unit', 'unit', 400, null, '{gluten,milk}', 'freezer', 180),
    ('Verduras congeladas', 'Congelados', 'g', 'g', null, null, '{}', 'freezer', 365),
    ('Agua del grifo', 'Bebidas', 'ml', 'l', null, 1, '{}', 'pantry', null),
    ('Agua mineral', 'Bebidas', 'ml', 'l', null, 1, '{}', 'pantry', 365),
    ('Cerveza', 'Bebidas', 'ml', 'ml', null, 1.01, '{gluten}', 'pantry', 180),
    ('Vino blanco', 'Bebidas', 'ml', 'ml', null, 0.99, '{sulphites}', 'pantry', 730),
    ('Zumo de naranja', 'Bebidas', 'ml', 'l', null, 1.04, '{}', 'fridge', 7),
    ('Detergente', 'Limpieza e higiene', 'ml', 'l', null, null, '{}', 'pantry', null),
    ('Papel higiénico', 'Limpieza e higiene', 'unit', 'unit', null, null, '{}', 'pantry', null)
  ) as p (name, category, base, display, weight, density, allergens, location, days)
  join public.product_categories c on c.household_id = p_household_id and c.name = p.category
  join public.storage_locations l on l.household_id = p_household_id and l.kind = p.location;
end;
$$;

create or replace function public.create_household(p_name text)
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
  perform private.seed_household(v_id);
  return v_id;
end;
$$;

-- Los hogares creados antes de esta migración también reciben el catálogo.
select private.seed_household(id) from public.households;
