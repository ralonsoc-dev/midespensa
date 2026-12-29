-- Fase 2: lotes, movimientos y operaciones de existencias.
-- Los clientes solo leen estas tablas: cada cambio pasa por una función (RN-06 y RN-07).

create table public.inventory_lots (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  product_id uuid not null,
  location_id uuid,
  quantity numeric(14, 3) not null check (quantity >= 0 and quantity <> 'NaN'), -- RN-03
  expires_on date,
  unit_cost numeric(14, 6) check (unit_cost >= 0 and unit_cost <> 'NaN'),
  -- clock_timestamp distingue el orden de lo creado en una misma transacción.
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  unique (household_id, id),
  foreign key (household_id, product_id)
    references public.products (household_id, id) on delete cascade,
  foreign key (household_id, location_id)
    references public.storage_locations (household_id, id) on delete set null (location_id)
);
create index inventory_lots_fefo_idx on public.inventory_lots
  (household_id, product_id, expires_on nulls last, created_at) where quantity > 0;
create index inventory_lots_expiry_idx on public.inventory_lots
  (household_id, expires_on) where quantity > 0;
create index inventory_lots_product_idx on public.inventory_lots (household_id, product_id);
create index inventory_lots_location_idx on public.inventory_lots (household_id, location_id);
create trigger set_updated_at before update on public.inventory_lots
  for each row execute function private.set_updated_at();

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  product_id uuid not null,
  lot_id uuid not null,
  type text not null,
  quantity_delta numeric(14, 3) not null check (quantity_delta <> 'NaN'),
  unit_cost numeric(14, 6),
  reason text check (char_length(reason) between 1 and 200),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  foreign key (household_id, product_id)
    references public.products (household_id, id) on delete cascade,
  foreign key (household_id, lot_id)
    references public.inventory_lots (household_id, id) on delete cascade,
  check (case type
    when 'entry' then quantity_delta > 0
    when 'consumption' then quantity_delta < 0
    when 'waste' then quantity_delta < 0
    when 'adjustment' then quantity_delta <> 0
    else false end),
  -- Lista cerrada para poder agrupar el desperdicio por motivo.
  check (type <> 'waste'
    or (reason is not null and reason in ('expired', 'spoiled', 'not_liked', 'other')))
);
create index inventory_movements_product_idx on public.inventory_movements
  (household_id, product_id, created_at desc);
create index inventory_movements_date_idx on public.inventory_movements
  (household_id, created_at desc);
create index inventory_movements_type_idx on public.inventory_movements
  (household_id, type, created_at);
create index inventory_movements_lot_idx on public.inventory_movements (household_id, lot_id);
create index inventory_movements_created_by_idx on public.inventory_movements (created_by);

create table public.idempotency_keys (
  household_id uuid not null references public.households (id) on delete cascade,
  key uuid not null,
  operation text not null,
  request_hash text not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (household_id, key)
);

-- RLS ------------------------------------------------------------------------

alter table public.inventory_lots enable row level security;
alter table public.inventory_movements enable row level security;
-- Sin políticas ni permisos: solo la usan las funciones.
alter table public.idempotency_keys enable row level security;

grant select on public.inventory_lots, public.inventory_movements to authenticated;
create policy "leer lotes del hogar" on public.inventory_lots
  for select to authenticated using (household_id in (select private.my_household_ids()));
create policy "leer movimientos del hogar" on public.inventory_movements
  for select to authenticated using (household_id in (select private.my_household_ids()));

-- Cambios de producto que romperían sus existencias --------------------------

create function private.protect_product_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.base_unit_code <> old.base_unit_code and exists (
    select 1 from public.inventory_movements
    where household_id = old.household_id and product_id = old.id)
  then
    raise exception 'unit_locked';
  end if;
  if ((new.archived_at is not null and old.archived_at is null)
      or (old.tracks_inventory and not new.tracks_inventory))
    and exists (
      select 1 from public.inventory_lots
      where household_id = old.household_id and product_id = old.id and quantity > 0)
  then
    raise exception 'product_has_stock';
  end if;
  return new;
end;
$$;

create trigger protect_product_stock before update on public.products
  for each row execute function private.protect_product_stock();

-- Piezas comunes -------------------------------------------------------------

/* Hoy en la zona horaria del hogar. */
create function private.household_today(p_household_id uuid)
returns date
language sql stable
set search_path = ''
as $$
  select (now() at time zone timezone)::date from public.households where id = p_household_id;
$$;

/*
  Exige pertenecer al hogar y bloquea el producto. Todas las operaciones de existencias
  empiezan aquí, así que dos cambios del mismo producto nunca se cruzan.
  Quien necesite varios productos debe bloquearlos por orden de id.
*/
create function private.lock_product(p_product_id uuid)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products;
begin
  select * into v_product from public.products
  where id = p_product_id and household_id in (select private.my_household_ids())
  for update;
  if not found then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return v_product;
end;
$$;

/* RN-23: devuelve la respuesta guardada si la clave ya se usó, o null si es nueva. */
create function private.claim_key(
  p_household_id uuid, p_key uuid, p_operation text, p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(sha256(convert_to(p_request::text, 'UTF8')), 'hex');
  v_saved public.idempotency_keys;
begin
  if p_key is null then
    raise exception 'missing_key';
  end if;
  -- Si otra petición con la misma clave está en marcha, espera a que termine.
  insert into public.idempotency_keys (household_id, key, operation, request_hash)
  values (p_household_id, p_key, p_operation, v_hash)
  on conflict do nothing;
  if found then
    delete from public.idempotency_keys
    where household_id = p_household_id and created_at < now() - interval '30 days';
    return null;
  end if;
  select * into v_saved from public.idempotency_keys
  where household_id = p_household_id and key = p_key;
  if v_saved.operation <> p_operation or v_saved.request_hash <> v_hash then
    raise exception 'key_reused';
  end if;
  return v_saved.response;
end;
$$;

create function private.save_response(p_household_id uuid, p_key uuid, p_response jsonb)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  update public.idempotency_keys set response = p_response
  where household_id = p_household_id and key = p_key
  returning response;
$$;

/* Convierte a la unidad base del producto (RN-08 y RN-09). */
create function private.to_base(p_product public.products, p_quantity numeric, p_unit_code text)
returns numeric
language plpgsql stable
set search_path = ''
as $$
declare
  v_quantity numeric;
begin
  if p_quantity is null or p_quantity < 0 or p_quantity in ('NaN', 'Infinity') then
    raise exception 'invalid_quantity';
  end if;
  v_quantity := round(private.convert_quantity(p_quantity, p_unit_code, p_product.base_unit_code,
    p_product.unit_weight_g, p_product.density_g_per_ml), 3);
  if v_quantity is null then
    raise exception 'unit_not_convertible';
  end if;
  return v_quantity;
end;
$$;

/* Único punto que cambia la cantidad de un lote: el saldo y su movimiento van juntos (RN-07). */
create function private.move_stock(
  p_lot public.inventory_lots, p_type text, p_delta numeric, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.inventory_lots set quantity = quantity + p_delta where id = p_lot.id;
  insert into public.inventory_movements
    (household_id, product_id, lot_id, type, quantity_delta, unit_cost, reason, created_by)
  values (p_lot.household_id, p_lot.product_id, p_lot.id, p_type, p_delta, p_lot.unit_cost,
    nullif(btrim(p_reason), ''), auth.uid());
end;
$$;

-- Operaciones ----------------------------------------------------------------

create function public.add_stock(
  p_key uuid,
  p_product_id uuid,
  p_quantity numeric,
  p_unit_code text,
  p_location_id uuid default null,
  p_expires_on date default null,
  p_total_cost numeric default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products := private.lock_product(p_product_id);
  v_saved jsonb;
  v_quantity numeric;
  v_lot public.inventory_lots;
begin
  v_saved := private.claim_key(v_product.household_id, p_key, 'add_stock', jsonb_build_array(
    p_product_id, p_quantity, p_unit_code, p_location_id, p_expires_on, p_total_cost));
  if v_saved is not null then
    return v_saved;
  end if;
  if v_product.archived_at is not null or not v_product.tracks_inventory then
    raise exception 'product_not_tracked';
  end if;
  v_quantity := private.to_base(v_product, p_quantity, p_unit_code);
  if v_quantity = 0 then
    raise exception 'invalid_quantity';
  end if;
  insert into public.inventory_lots
    (household_id, product_id, location_id, quantity, expires_on, unit_cost)
  values (v_product.household_id, v_product.id, p_location_id, 0, p_expires_on,
    p_total_cost / v_quantity)
  returning * into v_lot;
  perform private.move_stock(v_lot, 'entry', v_quantity, null);
  return private.save_response(v_product.household_id, p_key,
    jsonb_build_object('lot_id', v_lot.id, 'quantity', v_quantity));
end;
$$;

/*
  RN-04: gasta primero lo que antes caduca; lo que no tiene fecha va al final.
  RN-05: lo caducado solo se usa con p_include_expired.
  Con p_lot_id se limita a ese lote. Si no hay suficiente, no se descuenta nada.
*/
create function public.consume_stock(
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
  v_today date := private.household_today(v_product.household_id);
  v_saved jsonb;
  v_quantity numeric;
  v_left numeric;
  v_part numeric;
  v_lot public.inventory_lots;
  v_lots jsonb := '[]';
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
  v_left := v_quantity;
  for v_lot in
    select * from public.inventory_lots
    where household_id = v_product.household_id and product_id = v_product.id and quantity > 0
      and (p_lot_id is null or id = p_lot_id)
      and (p_include_expired or expires_on is null or expires_on >= v_today)
    order by expires_on nulls last, created_at, id
    for update
  loop
    v_part := least(v_left, v_lot.quantity);
    perform private.move_stock(v_lot, p_type, -v_part, p_reason);
    v_lots := v_lots || jsonb_build_object('lot_id', v_lot.id, 'quantity', v_part);
    v_left := v_left - v_part;
    exit when v_left = 0;
  end loop;
  if v_left > 0 then
    raise exception 'insufficient_stock';
  end if;
  return private.save_response(v_product.household_id, p_key,
    jsonb_build_object('quantity', v_quantity, 'lots', v_lots));
end;
$$;

/* Producto de un lote visible para quien llama. */
create function private.lot_product(p_lot_id uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select product_id from public.inventory_lots
  where id = p_lot_id and household_id in (select private.my_household_ids());
$$;

create function public.adjust_lot(
  p_key uuid,
  p_lot_id uuid,
  p_quantity numeric,
  p_unit_code text,
  p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.products := private.lock_product(private.lot_product(p_lot_id));
  v_saved jsonb;
  v_quantity numeric;
  v_lot public.inventory_lots;
begin
  v_saved := private.claim_key(v_product.household_id, p_key, 'adjust_lot',
    jsonb_build_array(p_lot_id, p_quantity, p_unit_code, p_reason));
  if v_saved is not null then
    return v_saved;
  end if;
  if v_product.archived_at is not null or not v_product.tracks_inventory then
    raise exception 'product_not_tracked';
  end if;
  v_quantity := private.to_base(v_product, p_quantity, p_unit_code);
  select * into v_lot from public.inventory_lots where id = p_lot_id for update;
  if v_quantity <> v_lot.quantity then
    perform private.move_stock(v_lot, 'adjustment', v_quantity - v_lot.quantity, p_reason);
  end if;
  return private.save_response(v_product.household_id, p_key,
    jsonb_build_object('lot_id', p_lot_id, 'quantity', v_quantity));
end;
$$;

/* No necesita clave: repetirla deja el mismo resultado. */
create function public.update_lot_details(
  p_lot_id uuid, p_location_id uuid default null, p_expires_on date default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.lock_product(private.lot_product(p_lot_id));
  update public.inventory_lots set location_id = p_location_id, expires_on = p_expires_on
  where id = p_lot_id;
end;
$$;

grant execute on function
  public.add_stock(uuid, uuid, numeric, text, uuid, date, numeric),
  public.consume_stock(uuid, uuid, numeric, text, text, text, boolean, uuid),
  public.adjust_lot(uuid, uuid, numeric, text, text),
  public.update_lot_details(uuid, uuid, date)
  to authenticated;
