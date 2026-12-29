-- Fase 4: qué falta para cada comida, y preparar o deshacer descontando existencias.

alter table public.inventory_movements
  add column meal_plan_entry_id uuid,
  add column reverses_movement_id uuid unique references public.inventory_movements (id),
  -- Una comida deshecha se puede quitar del menú: el historial conserva el movimiento.
  add foreign key (household_id, meal_plan_entry_id)
    references public.meal_plan_entries (household_id, id) on delete set null (meal_plan_entry_id);
create index inventory_movements_meal_idx on public.inventory_movements
  (household_id, meal_plan_entry_id);

-- Un movimiento inverso conserva el tipo del original, con signo contrario.
alter table public.inventory_movements drop constraint inventory_movements_check;
alter table public.inventory_movements add constraint inventory_movements_sign_check check (
  case
    when reverses_movement_id is not null then quantity_delta <> 0
    when type = 'entry' then quantity_delta > 0
    when type in ('consumption', 'waste') then quantity_delta < 0
    when type = 'adjustment' then quantity_delta <> 0
    else false
  end);

-- Piezas comunes -------------------------------------------------------------

drop function private.move_stock(public.inventory_lots, text, numeric, text);
/* Único punto que cambia la cantidad de un lote: el saldo y su movimiento van juntos (RN-07). */
create function private.move_stock(
  p_lot public.inventory_lots, p_type text, p_delta numeric, p_reason text,
  p_meal_id uuid default null, p_reverses uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.inventory_lots set quantity = quantity + p_delta where id = p_lot.id;
  insert into public.inventory_movements (household_id, product_id, lot_id, type, quantity_delta,
    unit_cost, reason, meal_plan_entry_id, reverses_movement_id, created_by)
  values (p_lot.household_id, p_lot.product_id, p_lot.id, p_type, p_delta, p_lot.unit_cost,
    nullif(btrim(p_reason), ''), p_meal_id, p_reverses, auth.uid());
end;
$$;

/*
  RN-04: gasta primero lo que antes caduca; lo que no tiene fecha va al final.
  RN-05: solo usa lo que no había caducado en p_valid_on; null admite también lo caducado.
  Gasta como mucho lo que hay y devuelve cuánto ha salido de cada lote.
  El producto ya tiene que estar bloqueado.
*/
create function private.take_stock(
  p_product public.products, p_quantity numeric, p_type text, p_reason text,
  p_valid_on date, p_lot_id uuid default null, p_meal_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_left numeric := p_quantity;
  v_part numeric;
  v_lot public.inventory_lots;
  v_lots jsonb := '[]';
begin
  for v_lot in
    select * from public.inventory_lots
    where household_id = p_product.household_id and product_id = p_product.id and quantity > 0
      and (p_lot_id is null or id = p_lot_id)
      and (p_valid_on is null or expires_on is null or expires_on >= p_valid_on)
    order by expires_on nulls last, created_at, id
    for update
  loop
    exit when v_left = 0;
    v_part := least(v_left, v_lot.quantity);
    perform private.move_stock(v_lot, p_type, -v_part, p_reason, p_meal_id);
    v_lots := v_lots || jsonb_build_object('lot_id', v_lot.id, 'quantity', v_part);
    v_left := v_left - v_part;
  end loop;
  return v_lots;
end;
$$;

create function private.lots_total(p_lots jsonb)
returns numeric
language sql immutable
set search_path = ''
as $$
  select coalesce(sum((lot ->> 'quantity')::numeric), 0) from jsonb_array_elements(p_lots) as lot;
$$;

/* Igual que antes, pero comparte el reparto por lotes con prepare_meal. */
create or replace function public.consume_stock(
  p_key uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_unit_code text,
  p_type text default 'consumption',
  p_reason text default null,
  p_include_expired boolean default false,
  p_lot_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products := private.lock_product(p_product_id);
  v_saved jsonb;
  v_quantity numeric;
  v_lots jsonb;
begin
  if p_type is null or p_type not in ('consumption', 'waste') then
    raise exception 'invalid_type';
  end if;
  v_saved := private.claim_key(v_product.household_id, p_key, 'consume_stock', jsonb_build_array(
    p_product_id, p_quantity, p_unit_code, p_type, p_reason, p_include_expired, p_lot_id));
  if v_saved is not null then
    return v_saved;
  end if;
  v_quantity := private.to_base(v_product, p_quantity, p_unit_code);
  if v_quantity = 0 then
    raise exception 'invalid_quantity';
  end if;
  v_lots := private.take_stock(v_product, v_quantity, p_type, p_reason,
    case when p_include_expired then null else private.household_today(v_product.household_id) end,
    p_lot_id);
  if private.lots_total(v_lots) < v_quantity then
    raise exception 'insufficient_stock';
  end if;
  return private.save_response(v_product.household_id, p_key,
    jsonb_build_object('quantity', v_quantity, 'lots', v_lots));
end;
$$;

-- Motor de necesidades (RN-13 a RN-17) ---------------------------------------

/*
  Recorre las comidas planificadas desde hoy, en orden, y gasta virtualmente los lotes que
  siguen siendo válidos cada día. Devuelve, en unidad base, lo que necesita y lo que le falta
  a cada comida del periodo. Las anteriores al periodo también gastan (RN-14).
*/
create function private.simulate_needs(
  p_household_id uuid, p_from date, p_to date, p_include_optional boolean default false)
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
    order by i.product_id, e.entry_date,
      array_position(array['breakfast', 'lunch', 'snack', 'dinner'], e.meal_type),
      e.created_at, e.id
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

/* RF-305. A quien no es del hogar no le devuelve nada. */
create function public.meal_availability(p_household_id uuid, p_from date, p_to date)
returns table (entry_id uuid, product_id uuid, needed numeric, missing numeric)
language sql stable security definer
set search_path = ''
as $$
  select s.entry_id, s.product_id, s.needed, s.missing
  from private.simulate_needs(p_household_id, p_from, p_to) s
  where p_household_id in (select private.my_household_ids());
$$;

-- Preparar y deshacer --------------------------------------------------------

/* Exige pertenecer al hogar y bloquea la comida: solo se prepara o se deshace una vez (RN-02). */
create function private.lock_meal(p_entry_id uuid)
returns public.meal_plan_entries
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meal_plan_entries;
begin
  select * into v_meal from public.meal_plan_entries
  where id = p_entry_id and household_id in (select private.my_household_ids())
  for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return v_meal;
end;
$$;

/*
  RF-306: descuenta p_items [{product_id, quantity, unit_code}] y marca la comida como preparada.
  Si algo no llega, falla sin descontar nada, salvo con p_allow_partial.
  En una comida de un día pasado vale lo que aquel día no había caducado.
*/
create function public.prepare_meal(
  p_key uuid, p_entry_id uuid, p_items jsonb, p_allow_partial boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meal_plan_entries := private.lock_meal(p_entry_id);
  v_valid_on date := least(v_meal.entry_date, private.household_today(v_meal.household_id));
  v_saved jsonb;
  v_item record;
  v_product public.products;
  v_quantity numeric;
  v_left numeric;
  v_missing jsonb := '[]';
begin
  v_saved := private.claim_key(v_meal.household_id, p_key, 'prepare_meal',
    jsonb_build_array(p_entry_id, p_items, p_allow_partial));
  if v_saved is not null then
    return v_saved;
  end if;
  if v_meal.status <> 'planned' then
    raise exception 'meal_locked';
  end if;

  -- Por orden de id, para no cruzarse con otra operación de varios productos.
  for v_item in
    select (i ->> 'product_id')::uuid as product_id, (i ->> 'quantity')::numeric as quantity,
      i ->> 'unit_code' as unit_code
    from jsonb_array_elements(coalesce(p_items, '[]')) as i order by 1
  loop
    v_product := private.lock_product(v_item.product_id);
    if v_product.household_id <> v_meal.household_id then
      raise exception 'not_allowed' using errcode = '42501';
    end if;
    if not v_product.tracks_inventory then
      raise exception 'product_not_tracked';
    end if;
    v_quantity := private.to_base(v_product, v_item.quantity, v_item.unit_code);
    v_left := v_quantity - private.lots_total(private.take_stock(
      v_product, v_quantity, 'consumption', null, v_valid_on, null, v_meal.id));
    if v_left > 0 then
      if p_allow_partial is not true then
        raise exception 'insufficient_stock';
      end if;
      v_missing := v_missing || jsonb_build_object('product_id', v_product.id, 'quantity', v_left);
    end if;
  end loop;

  update public.meal_plan_entries
  set status = 'prepared', prepared_at = now(), prepared_by = auth.uid()
  where id = v_meal.id;
  return private.save_response(v_meal.household_id, p_key,
    jsonb_build_object('missing', v_missing));
end;
$$;

/* RF-307: devuelve cada cantidad a su lote y la comida vuelve a estar planificada. */
create function public.revert_meal_preparation(p_key uuid, p_entry_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meal public.meal_plan_entries := private.lock_meal(p_entry_id);
  v_saved jsonb;
  v_movement public.inventory_movements;
  v_product public.products;
  v_lot public.inventory_lots;
  v_count int := 0;
begin
  v_saved := private.claim_key(v_meal.household_id, p_key, 'revert_meal_preparation',
    jsonb_build_array(p_entry_id));
  if v_saved is not null then
    return v_saved;
  end if;
  if v_meal.status <> 'prepared' then
    raise exception 'meal_not_prepared';
  end if;

  for v_movement in
    select * from public.inventory_movements m
    where m.household_id = v_meal.household_id and m.meal_plan_entry_id = v_meal.id
      and m.reverses_movement_id is null
      and not exists (
        select 1 from public.inventory_movements r where r.reverses_movement_id = m.id)
    order by m.product_id, m.created_at
  loop
    v_product := private.lock_product(v_movement.product_id);
    if v_product.archived_at is not null or not v_product.tracks_inventory then
      raise exception 'product_not_tracked';
    end if;
    select * into v_lot from public.inventory_lots where id = v_movement.lot_id for update;
    perform private.move_stock(v_lot, v_movement.type, -v_movement.quantity_delta, null,
      v_meal.id, v_movement.id);
    v_count := v_count + 1;
  end loop;

  update public.meal_plan_entries
  set status = 'planned', prepared_at = null, prepared_by = null
  where id = v_meal.id;
  return private.save_response(v_meal.household_id, p_key,
    jsonb_build_object('returned', v_count));
end;
$$;

grant execute on function
  public.meal_availability(uuid, date, date),
  public.prepare_meal(uuid, uuid, jsonb, boolean),
  public.revert_meal_preparation(uuid, uuid)
  to authenticated;
