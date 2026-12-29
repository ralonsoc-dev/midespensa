-- Fase 6: compras sin lista (RF-702) y corrección de compras (RF-707).

/*
  Crea la compra, sus líneas, los lotes y sus entradas. Lo comparten las compras con y sin lista;
  quien llama comprueba antes los permisos y la clave.
  p_lines: [{item_id, product_id, description, quantity, unit_code, line_total, location_id,
  expires_on}]. El texto libre y los productos sin control de existencias no crean lote.
*/
create function private.save_purchase(
  p_household_id uuid, p_list_id uuid, p_store_name text, p_purchased_on date, p_total numeric,
  p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase uuid;
  v_item record;
  v_product public.products;
  v_base numeric;
  v_line uuid;
  v_lot public.inventory_lots;
begin
  perform private.check_purchase(p_household_id, p_purchased_on, p_total);
  insert into public.purchases
    (household_id, shopping_list_id, store_name, purchased_on, total_amount)
  values (p_household_id, p_list_id, nullif(btrim(p_store_name), ''), p_purchased_on, p_total)
  returning id into v_purchase;

  -- Por orden de producto, para no cruzarse con otra operación de varios productos.
  for v_item in
    select (i ->> 'item_id')::uuid as item_id, (i ->> 'product_id')::uuid as product_id,
      nullif(btrim(i ->> 'description'), '') as description,
      (i ->> 'quantity')::numeric as quantity, i ->> 'unit_code' as unit_code,
      (i ->> 'line_total')::numeric as line_total, (i ->> 'location_id')::uuid as location_id,
      (i ->> 'expires_on')::date as expires_on
    from jsonb_array_elements(p_lines) with ordinality as lines (i, position)
    order by (i ->> 'product_id')::uuid nulls last, position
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
    values (p_household_id, v_purchase, v_item.product_id, v_item.description,
      v_product.category_id, v_item.item_id, v_item.quantity,
      case when v_item.quantity is not null then v_item.unit_code end, v_base, v_item.line_total)
    returning id into v_line;

    if v_product.tracks_inventory and v_product.archived_at is null then
      insert into public.inventory_lots
        (household_id, product_id, location_id, quantity, expires_on, unit_cost)
      values (p_household_id, v_product.id, v_item.location_id, 0, v_item.expires_on,
        v_item.line_total / v_base)
      returning * into v_lot;
      perform private.move_stock(v_lot, 'entry', v_base, null, p_purchase_item_id => v_line);
    end if;
  end loop;
  return v_purchase;
end;
$$;

create function private.check_purchase(p_household_id uuid, p_purchased_on date, p_total numeric)
returns void
language plpgsql stable
security definer
set search_path = ''
as $$
begin
  if p_purchased_on is null or p_purchased_on < '2000-01-01'
    or p_purchased_on > private.household_today(p_household_id)
  then
    raise exception 'invalid_purchase_date';
  end if;
  if p_total is null or p_total not between 0 and 1000000 then
    raise exception 'invalid_amount';
  end if;
end;
$$;

/*
  RF-606 y RN-21: todo o nada.
  p_items: [{item_id, quantity, unit_code, line_total, location_id, expires_on}]. Lo que no se
  envía sigue pendiente (RN-24).
*/
create or replace function public.confirm_purchase(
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
  v_lines jsonb;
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
  -- Qué se compra lo dice la lista, no quien llama.
  select jsonb_agg(i || jsonb_build_object(
    'product_id', l.product_id, 'description', l.description) order by l.id)
  into v_lines
  from jsonb_array_elements(p_items) as i
  join public.shopping_list_items l on l.id = (i ->> 'item_id')::uuid;

  v_purchase := private.save_purchase(
    v_list.household_id, v_list.id, p_store_name, p_purchased_on, p_total, v_lines);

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

/*
  RF-702: una compra sin lista. p_items lleva product_id o description en vez de item_id, y puede
  ir vacío: entonces solo se anota el gasto.
*/
create function public.register_purchase(
  p_key uuid, p_household_id uuid, p_store_name text, p_purchased_on date, p_total numeric,
  p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_saved jsonb;
  v_lines jsonb;
begin
  if p_household_id is null or p_household_id not in (select private.my_household_ids()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  v_saved := private.claim_key(p_household_id, p_key, 'register_purchase',
    jsonb_build_array(p_store_name, p_purchased_on, p_total, p_items));
  if v_saved is not null then
    return v_saved;
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'empty_purchase';
  end if;
  -- Sin item_id: una línea de una lista solo se compra al confirmarla (RN-22).
  select coalesce(jsonb_agg(i - 'item_id' order by position), '[]') into v_lines
  from jsonb_array_elements(p_items) with ordinality as lines (i, position);
  return private.save_response(p_household_id, p_key, jsonb_build_object('purchase_id',
    private.save_purchase(
      p_household_id, null, p_store_name, p_purchased_on, p_total, v_lines)));
end;
$$;
revoke execute on function
  public.register_purchase(uuid, uuid, text, date, numeric, jsonb) from public, anon;
grant execute on function
  public.register_purchase(uuid, uuid, text, date, numeric, jsonb) to authenticated;

/*
  RF-707: corrige supermercado, fecha, total y precios. p_prices: [{id, line_total}]; lo que no se
  envía no cambia. El coste pasa a los lotes y a sus movimientos, para que lo gastado y lo tirado
  valgan lo que costaron. Las cantidades no se tocan: se corrigen con un ajuste de inventario.
*/
create function public.update_purchase(
  p_purchase_id uuid, p_store_name text, p_purchased_on date, p_total numeric, p_prices jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase public.purchases;
  v_line record;
  v_cost numeric;
begin
  select * into v_purchase from public.purchases
  where id = p_purchase_id and household_id in (select private.my_household_ids()) for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform private.check_purchase(v_purchase.household_id, p_purchased_on, p_total);
  if jsonb_typeof(p_prices) is distinct from 'array' then
    raise exception 'invalid_amount';
  end if;
  if exists (select 1 from jsonb_array_elements(p_prices) as i
    where not exists (select 1 from public.purchase_items l
      where l.household_id = v_purchase.household_id and l.purchase_id = v_purchase.id
        and l.id = (i ->> 'id')::uuid))
  then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  update public.purchases
  set store_name = nullif(btrim(p_store_name), ''), purchased_on = p_purchased_on,
    total_amount = p_total
  where id = v_purchase.id;

  for v_line in
    select l.id, l.product_id, l.base_quantity, (i ->> 'line_total')::numeric as line_total
    from jsonb_array_elements(p_prices) as i
    join public.purchase_items l on l.id = (i ->> 'id')::uuid
    where l.line_total is distinct from (i ->> 'line_total')::numeric
    order by l.product_id nulls last, l.id
  loop
    if v_line.line_total not between 0 and 1000000 then
      raise exception 'invalid_amount';
    end if;
    update public.purchase_items set line_total = v_line.line_total where id = v_line.id;
    if v_line.product_id is not null then
      -- El bloqueo evita que un consumo simultáneo copie el coste anterior.
      perform private.lock_product(v_line.product_id);
      v_cost := v_line.line_total / v_line.base_quantity;
      update public.inventory_lots set unit_cost = v_cost
      where household_id = v_purchase.household_id and id in (
        select lot_id from public.inventory_movements
        where household_id = v_purchase.household_id and purchase_item_id = v_line.id);
      update public.inventory_movements set unit_cost = v_cost
      where household_id = v_purchase.household_id and lot_id in (
        select lot_id from public.inventory_movements
        where household_id = v_purchase.household_id and purchase_item_id = v_line.id);
    end if;
  end loop;
end;
$$;
revoke execute on function
  public.update_purchase(uuid, text, date, numeric, jsonb) from public, anon;
grant execute on function
  public.update_purchase(uuid, text, date, numeric, jsonb) to authenticated;
