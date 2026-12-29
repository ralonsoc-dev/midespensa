-- Fase 5: listas de la compra, generación desde el menú y aviso de cambios en directo.

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  status text not null default 'active' check (status in ('active', 'archived')),
  -- Con qué se generó la última vez, para poder repetirlo.
  period_from date,
  period_to date,
  include_optional boolean not null default false,
  include_min_stock boolean not null default false,
  generated_at timestamptz,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  check (num_nonnulls(period_from, period_to, generated_at) in (0, 3)),
  check (period_from <= period_to)
);
create index shopping_lists_created_by_idx on public.shopping_lists (created_by);
create trigger set_updated_at before update on public.shopping_lists
  for each row execute function private.set_updated_at();

create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  shopping_list_id uuid not null,
  product_id uuid,
  description text check (char_length(btrim(description)) between 1 and 120),
  source text not null default 'manual' check (source in ('manual', 'auto')),
  needed_quantity numeric(12, 3) check (needed_quantity > 0),
  unit_code text references public.units (code),
  -- Comidas que originan la línea: [{date, meal_type, title}]. Todo nulo es el stock mínimo.
  needed_for jsonb not null default '[]',
  is_checked boolean not null default false,
  checked_by uuid references public.profiles (id) on delete set null,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (household_id, shopping_list_id)
    references public.shopping_lists (household_id, id) on delete cascade,
  foreign key (household_id, product_id) references public.products (household_id, id),
  check (num_nonnulls(product_id, description) = 1),
  check ((needed_quantity is null) = (unit_code is null)),
  check (source = 'manual' or (product_id is not null and needed_quantity is not null)),
  check (is_checked = (checked_at is not null))
);
create index shopping_list_items_list_idx on public.shopping_list_items
  (household_id, shopping_list_id);
create index shopping_list_items_product_idx on public.shopping_list_items
  (household_id, product_id);
create index shopping_list_items_unit_idx on public.shopping_list_items (unit_code);
create index shopping_list_items_checked_by_idx on public.shopping_list_items (checked_by);
create trigger set_updated_at before update on public.shopping_list_items
  for each row execute function private.set_updated_at();

/* Quién y cuándo lo pone el servidor. */
create function private.stamp_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_checked is distinct from old.is_checked then
    new.checked_by := case when new.is_checked then auth.uid() end;
    new.checked_at := case when new.is_checked then now() end;
  end if;
  return new;
end;
$$;
create trigger stamp_check before update on public.shopping_list_items
  for each row execute function private.stamp_check();

-- El origen, el periodo y las comidas solo los escribe la función que genera la lista.
alter table public.shopping_lists enable row level security;
alter table public.shopping_list_items enable row level security;
grant select, delete, insert (id, household_id, name), update (name, status)
  on public.shopping_lists to authenticated;
grant select, delete,
  insert (id, household_id, shopping_list_id, product_id, description, needed_quantity, unit_code),
  update (description, needed_quantity, unit_code, is_checked)
  on public.shopping_list_items to authenticated;
create policy "usar las listas del hogar" on public.shopping_lists
  for all to authenticated
  using (household_id in (select private.my_household_ids()))
  with check (household_id in (select private.my_household_ids()));
create policy "usar las líneas del hogar" on public.shopping_list_items
  for all to authenticated
  using (household_id in (select private.my_household_ids()))
  with check (household_id in (select private.my_household_ids()));

-- Generar la lista -----------------------------------------------------------

drop function private.simulate_needs(uuid, date, date, boolean);
/*
  Recorre las comidas planificadas desde hoy, en orden, y gasta virtualmente los lotes que
  siguen siendo válidos cada día. Devuelve, en unidad base, lo que necesita y lo que le falta
  a cada comida del periodo. Las anteriores al periodo también gastan (RN-14).
  Con p_include_min, el stock mínimo es una necesidad más tras la última comida (RN-18):
  su fila lleva entry_id nulo.
*/
create function private.simulate_needs(
  p_household_id uuid, p_from date, p_to date, p_include_optional boolean default false,
  p_include_min boolean default false)
returns table (entry_id uuid, product_id uuid, needed numeric, missing numeric)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_need record;
  v_product uuid;
  v_lots numeric[];
  v_expiry date[];
  v_part numeric;
begin
  for v_need in
    select e.id as entry, e.entry_date as day, i.product_id as product,
      array_position(array['breakfast', 'lunch', 'snack', 'dinner'], e.meal_type) as turn,
      e.created_at as created,
      round(sum(private.convert_quantity(i.quantity, i.unit_code, p.base_unit_code,
        p.unit_weight_g, p.density_g_per_ml) * e.servings / r.servings), 3) as quantity
    from public.meal_plan_entries e
    join public.recipes r on r.id = e.recipe_id
    join public.recipe_ingredients i on i.recipe_id = r.id
    join public.products p on p.id = i.product_id
    where e.household_id = p_household_id and e.status = 'planned'
      and e.entry_date between private.household_today(p_household_id) and p_to
      and i.quantity is not null and p.tracks_inventory
      and (p_include_optional or not i.is_optional)
    group by e.id, i.product_id
    union all
    select null, p_to, p.id, null, null, p.min_stock
    from public.products p
    where p_include_min and p.household_id = p_household_id and p.min_stock > 0
      and p.tracks_inventory and p.archived_at is null
    order by product, day, turn nulls last, created, entry
  loop
    if v_product is distinct from v_need.product then
      v_product := v_need.product;
      select coalesce(array_agg(l.quantity order by l.expires_on nulls last, l.created_at, l.id), '{}'),
        coalesce(array_agg(coalesce(l.expires_on, 'infinity')
          order by l.expires_on nulls last, l.created_at, l.id), '{}')
      into v_lots, v_expiry
      from public.inventory_lots l
      where l.household_id = p_household_id and l.product_id = v_product and l.quantity > 0;
    end if;
    entry_id := v_need.entry;
    product_id := v_need.product;
    needed := v_need.quantity;
    missing := v_need.quantity;
    for n in 1 .. cardinality(v_lots) loop
      if v_expiry[n] >= v_need.day then
        v_part := least(missing, v_lots[n]);
        v_lots[n] := v_lots[n] - v_part;
        missing := missing - v_part;
      end if;
    end loop;
    if v_need.day >= p_from then
      return next;
    end if;
  end loop;
end;
$$;

/*
  RF-602: crea la lista si no existe y recalcula sus líneas automáticas (RN-19). Conserva las
  manuales y las marcadas; lo ya marcado se resta de lo que falta. Repetirla da lo mismo.
*/
create function public.generate_shopping_list(
  p_household_id uuid, p_list_id uuid, p_name text, p_from date, p_to date,
  p_include_optional boolean default false, p_include_min_stock boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.shopping_lists;
begin
  if p_household_id is null or p_household_id not in (select private.my_household_ids()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 61
    or p_to < private.household_today(p_household_id)
  then
    raise exception 'invalid_period';
  end if;
  insert into public.shopping_lists (id, household_id, name)
  values (p_list_id, p_household_id, p_name) on conflict (id) do nothing;
  -- El bloqueo evita líneas repetidas si dos personas la actualizan a la vez.
  select * into v_list from public.shopping_lists
  where id = p_list_id and household_id = p_household_id for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_list.status <> 'active' then
    raise exception 'list_archived';
  end if;

  update public.shopping_lists
  set period_from = p_from, period_to = p_to, generated_at = now(),
    include_optional = p_include_optional is true, include_min_stock = p_include_min_stock is true
  where id = p_list_id;
  delete from public.shopping_list_items
  where household_id = p_household_id and shopping_list_id = p_list_id
    and source = 'auto' and not is_checked;

  insert into public.shopping_list_items
    (household_id, shopping_list_id, product_id, source, needed_quantity, unit_code, needed_for)
  select p_household_id, p_list_id, q.product_id, 'auto', q.quantity, q.unit, q.needed_for
  from (
    select n.product_id, p.base_unit_code as unit, n.needed_for,
      -- RN-12. El redondeo previo absorbe los decimales de sumar varias comidas (3 × 0,667).
      case p.base_unit_code when 'unit' then ceil(round(n.total - coalesce(c.total, 0), 2))
        else n.total - coalesce(c.total, 0) end as quantity
    from (
      select s.product_id, sum(s.missing) as total,
        jsonb_agg(jsonb_build_object(
          'date', e.entry_date, 'meal_type', e.meal_type, 'title', r.title)
          order by e.entry_date nulls last, e.created_at) as needed_for
      from private.simulate_needs(
        p_household_id, p_from, p_to, p_include_optional is true, p_include_min_stock is true) s
      left join public.meal_plan_entries e on e.id = s.entry_id
      left join public.recipes r on r.id = e.recipe_id
      where s.missing > 0
      group by s.product_id
    ) n
    join public.products p on p.id = n.product_id
    left join lateral (
      select sum(i.needed_quantity) as total from public.shopping_list_items i
      where i.household_id = p_household_id and i.shopping_list_id = p_list_id
        and i.product_id = n.product_id and i.source = 'auto' and i.is_checked
        and i.unit_code = p.base_unit_code
    ) c on true
  ) q
  where q.quantity > 0;
end;
$$;
grant execute on function
  public.generate_shopping_list(uuid, uuid, text, date, date, boolean, boolean) to authenticated;

-- Tiempo real (RF-604) -------------------------------------------------------

/*
  Avisa a quienes tienen abierto el hogar de que una tabla ha cambiado. No envía datos:
  la aplicación los vuelve a leer con sus propios permisos. Un aviso por operación.
*/
create function private.announce_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household uuid;
begin
  for v_household in select distinct household_id from changed loop
    perform realtime.send(jsonb_build_object('table', tg_table_name), 'change',
      'household:' || v_household, true);
  end loop;
  return null;
end;
$$;

do $$
declare
  v_table text;
begin
  foreach v_table in array
    array['shopping_lists', 'shopping_list_items', 'meal_plan_entries', 'inventory_lots']
  loop
    execute format('create trigger announce_insert after insert on public.%I
      referencing new table as changed for each statement
      execute function private.announce_change()', v_table);
    execute format('create trigger announce_update after update on public.%I
      referencing new table as changed for each statement
      execute function private.announce_change()', v_table);
    execute format('create trigger announce_delete after delete on public.%I
      referencing old table as changed for each statement
      execute function private.announce_change()', v_table);
  end loop;
end;
$$;

-- Solo se escucha el canal del propio hogar, y nadie puede enviar por él.
create policy "escuchar los cambios del hogar" on realtime.messages
  for select to authenticated
  using (extension = 'broadcast' and (select realtime.topic()) in (
    select 'household:' || h from private.my_household_ids() as h));
