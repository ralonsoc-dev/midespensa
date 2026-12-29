-- Fase 5: datos reales de cada línea, confirmación de compra e historial.

alter table public.shopping_list_items
  add column actual_quantity numeric(12, 3) check (actual_quantity > 0),
  add column actual_unit_code text references public.units (code),
  -- Lo que ha costado la línea entera, no cada unidad.
  add column actual_price numeric(10, 2) check (actual_price >= 0),
  add column expires_on date,
  add column purchased_at timestamptz,
  add unique (household_id, id),
  add check ((actual_quantity is null) = (actual_unit_code is null)),
  add check (purchased_at is null or is_checked);
create index shopping_list_items_actual_unit_idx on public.shopping_list_items (actual_unit_code);
grant update (actual_quantity, actual_unit_code, actual_price, expires_on)
  on public.shopping_list_items to authenticated;

-- Lo comprado ya no se cambia ni se quita. purchased_at solo lo escribe confirm_purchase.
drop policy "usar las líneas del hogar" on public.shopping_list_items;
create policy "leer líneas del hogar" on public.shopping_list_items
  for select to authenticated using (household_id in (select private.my_household_ids()));
create policy "añadir líneas al hogar" on public.shopping_list_items
  for insert to authenticated with check (household_id in (select private.my_household_ids()));
create policy "cambiar líneas sin comprar" on public.shopping_list_items
  for update to authenticated
  using (purchased_at is null and household_id in (select private.my_household_ids()))
  with check (household_id in (select private.my_household_ids()));
create policy "quitar líneas sin comprar" on public.shopping_list_items
  for delete to authenticated
  using (purchased_at is null and household_id in (select private.my_household_ids()));

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  shopping_list_id uuid,
  store_name text check (char_length(btrim(store_name)) between 1 and 80),
  purchased_on date not null,
  -- RN-25: es el gasto, aunque las líneas sumen otra cosa.
  total_amount numeric(10, 2) not null check (total_amount >= 0),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (household_id, id),
  -- Sin «on delete»: una lista con compras no se borra, se archiva.
  foreign key (household_id, shopping_list_id)
    references public.shopping_lists (household_id, id)
);
create index purchases_date_idx on public.purchases
  (household_id, purchased_on desc, created_at desc);
create index purchases_list_idx on public.purchases (household_id, shopping_list_id);
create index purchases_created_by_idx on public.purchases (created_by);

create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  purchase_id uuid not null,
  product_id uuid,
  description text check (char_length(btrim(description)) between 1 and 120),
  -- Copia: cambiar de categoría un producto no altera los gastos pasados.
  category_id uuid,
  shopping_list_item_id uuid unique, -- RN-22
  quantity numeric(12, 3) check (quantity > 0),
  unit_code text references public.units (code),
  base_quantity numeric(14, 3) check (base_quantity > 0),
  line_total numeric(10, 2) check (line_total >= 0),
  unique (household_id, id),
  foreign key (household_id, purchase_id)
    references public.purchases (household_id, id) on delete cascade,
  foreign key (household_id, product_id) references public.products (household_id, id),
  foreign key (household_id, category_id)
    references public.product_categories (household_id, id) on delete set null (category_id),
  foreign key (household_id, shopping_list_item_id)
    references public.shopping_list_items (household_id, id),
  check (num_nonnulls(product_id, description) = 1),
  check ((quantity is null) = (unit_code is null))
);
create index purchase_items_purchase_idx on public.purchase_items (household_id, purchase_id);
create index purchase_items_product_idx on public.purchase_items (household_id, product_id);
create index purchase_items_category_idx on public.purchase_items (household_id, category_id);
create index purchase_items_list_item_idx on public.purchase_items
  (household_id, shopping_list_item_id);
create index purchase_items_unit_idx on public.purchase_items (unit_code);

alter table public.purchases enable row level security;
alter table public.purchase_items enable row level security;
grant select on public.purchases, public.purchase_items to authenticated;
create policy "leer compras del hogar" on public.purchases
  for select to authenticated using (household_id in (select private.my_household_ids()));
create policy "leer líneas de compra del hogar" on public.purchase_items
  for select to authenticated using (household_id in (select private.my_household_ids()));

-- Origen de las entradas -----------------------------------------------------

alter table public.inventory_movements
  add column purchase_item_id uuid,
  add foreign key (household_id, purchase_item_id)
    references public.purchase_items (household_id, id);
create index inventory_movements_purchase_idx on public.inventory_movements
  (household_id, purchase_item_id);

drop function private.move_stock(public.inventory_lots, text, numeric, text, uuid, uuid);
/* Único punto que cambia la cantidad de un lote: el saldo y su movimiento van juntos (RN-07). */
create function private.move_stock(
  p_lot public.inventory_lots, p_type text, p_delta numeric, p_reason text,
  p_meal_id uuid default null, p_reverses uuid default null,
  p_purchase_item_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.inventory_lots set quantity = quantity + p_delta where id = p_lot.id;
  insert into public.inventory_movements (household_id, product_id, lot_id, type, quantity_delta,
    unit_cost, reason, meal_plan_entry_id, reverses_movement_id, purchase_item_id, created_by)
  values (p_lot.household_id, p_lot.product_id, p_lot.id, p_type, p_delta, p_lot.unit_cost,
    nullif(btrim(p_reason), ''), p_meal_id, p_reverses, p_purchase_item_id, auth.uid());
end;
$$;

-- Generar: lo comprado ya está en las existencias, así que no se resta otra vez.
create or replace function public.generate_shopping_list(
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
    and source = 'auto' and not is_checked and purchased_at is null;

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
        and i.purchased_at is null
        and i.unit_code = p.base_unit_code
    ) c on true
  ) q
  where q.quantity > 0;
end;
$$;
-- Confirmar ------------------------------------------------------------------

/*
  RF-606 y RN-21: crea la compra, sus líneas, los lotes y sus entradas, todo o nada.
  p_items: [{item_id, quantity, unit_code, line_total, location_id, expires_on}]. Lo que no se
  envía sigue pendiente (RN-24). El texto libre y los productos sin control de existencias se
  guardan en la compra, pero no crean lote.
*/
create function public.confirm_purchase(
  p_key uuid, p_list_id uuid, p_store_name text, p_purchased_on date, p_total numeric,
  p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_list public.shopping_lists;
  v_saved jsonb;
  v_purchase uuid;
  v_count int;
  v_item record;
  v_product public.products;
  v_base numeric;
  v_line uuid;
  v_lot public.inventory_lots;
begin
  -- El bloqueo de la lista ordena a quienes confirman a la vez (RN-22).
  select * into v_list from public.shopping_lists
  where id = p_list_id and household_id in (select private.my_household_ids()) for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_saved := private.claim_key(v_list.household_id, p_key, 'confirm_purchase',
    jsonb_build_array(p_list_id, p_store_name, p_purchased_on, p_total, p_items));
  if v_saved is not null then
    return v_saved;
  end if;
  if v_list.status <> 'active' then
    raise exception 'list_archived';
  end if;
  if p_purchased_on is null or p_purchased_on < '2000-01-01'
    or p_purchased_on > private.household_today(v_list.household_id)
  then
    raise exception 'invalid_purchase_date';
  end if;
  if p_total is null or p_total not between 0 and 1000000 then
    raise exception 'invalid_amount';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty_purchase';
  end if;

  select count(*) into v_count from (
    select id from public.shopping_list_items
    where household_id = v_list.household_id and shopping_list_id = v_list.id
      and purchased_at is null
      and id in (select (i ->> 'item_id')::uuid from jsonb_array_elements(p_items) as i)
    for update
  ) found_items;
  if v_count <> jsonb_array_length(p_items) then
    raise exception 'items_changed';
  end if;

  insert into public.purchases
    (household_id, shopping_list_id, store_name, purchased_on, total_amount)
  values (v_list.household_id, v_list.id, nullif(btrim(p_store_name), ''), p_purchased_on, p_total)
  returning id into v_purchase;

  -- Por orden de producto, para no cruzarse con otra operación de varios productos.
  for v_item in
    select l.id, l.product_id, l.description, (i ->> 'quantity')::numeric as quantity,
      i ->> 'unit_code' as unit_code, (i ->> 'line_total')::numeric as line_total,
      (i ->> 'location_id')::uuid as location_id, (i ->> 'expires_on')::date as expires_on
    from jsonb_array_elements(p_items) as i
    join public.shopping_list_items l on l.id = (i ->> 'item_id')::uuid
    order by l.product_id nulls last, l.id
  loop
    if v_item.quantity <= 0 or v_item.quantity > 1000000 then
      raise exception 'invalid_quantity';
    end if;
    if v_item.line_total not between 0 and 1000000 then
      raise exception 'invalid_amount';
    end if;
    v_product := null;
    v_base := null;
    if v_item.product_id is not null then
      v_product := private.lock_product(v_item.product_id);
      if v_item.quantity is not null then
        v_base := nullif(private.to_base(v_product, v_item.quantity, v_item.unit_code), 0);
      end if;
      if v_base is null and v_product.tracks_inventory and v_product.archived_at is null then
        raise exception 'invalid_quantity';
      end if;
    end if;

    insert into public.purchase_items (household_id, purchase_id, product_id, description,
      category_id, shopping_list_item_id, quantity, unit_code, base_quantity, line_total)
    values (v_list.household_id, v_purchase, v_item.product_id, v_item.description,
      v_product.category_id, v_item.id, v_item.quantity,
      case when v_item.quantity is not null then v_item.unit_code end, v_base, v_item.line_total)
    returning id into v_line;

    if v_product.tracks_inventory and v_product.archived_at is null then
      insert into public.inventory_lots
        (household_id, product_id, location_id, quantity, expires_on, unit_cost)
      values (v_list.household_id, v_product.id, v_item.location_id, 0, v_item.expires_on,
        v_item.line_total / v_base)
      returning * into v_lot;
      perform private.move_stock(v_lot, 'entry', v_base, null, p_purchase_item_id => v_line);
    end if;
  end loop;

  update public.shopping_list_items set is_checked = true, purchased_at = now()
  where household_id = v_list.household_id
    and id in (select (i ->> 'item_id')::uuid from jsonb_array_elements(p_items) as i);
  -- Terminada: deja de aparecer entre las listas en uso, pero se puede recuperar.
  if not exists (select 1 from public.shopping_list_items
    where household_id = v_list.household_id and shopping_list_id = v_list.id
      and purchased_at is null)
  then
    update public.shopping_lists set status = 'archived' where id = v_list.id;
  end if;
  return private.save_response(v_list.household_id, p_key,
    jsonb_build_object('purchase_id', v_purchase));
end;
$$;
grant execute on function
  public.confirm_purchase(uuid, uuid, text, date, numeric, jsonb) to authenticated;
