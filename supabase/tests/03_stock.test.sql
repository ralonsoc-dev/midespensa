begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(48);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object(
      'sub', '00000000-0000-0000-0000-00000000000' || p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.logout() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
create temp table t (key text primary key, value uuid);
grant all on t to public;
create function pg_temp.v(p_key text) returns uuid language sql as
  $$ select value from t where key = p_key $$;
create function pg_temp.k(p_n int) returns uuid language sql as
  $$ select ('10000000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid $$;
create function pg_temp.today() returns date language sql as
  $$ select (now() at time zone 'Europe/Madrid')::date $$;
/* Cantidades de los lotes de un producto, en el orden en que se crearon. */
create function pg_temp.lots(p_product text) returns text language sql as $$
  select string_agg(trim_scale(quantity)::text, ',' order by created_at)
  from public.inventory_lots where product_id = pg_temp.v(p_product) $$;
grant execute on all functions in schema pg_temp to public;

-- 1 Ana (propietaria), 2 Bea (miembro), 3 Carla (ajena)
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000002', 'bea@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa'));
select pg_temp.logout();
insert into household_members values (pg_temp.v('casa'), '00000000-0000-0000-0000-000000000002', 'member');
insert into t select case name when 'Pechuga de pollo' then 'pollo' when 'Huevos' then 'huevos'
    when 'Cebolla' then 'cebolla' when 'Agua del grifo' then 'agua' end, id
  from products where household_id = pg_temp.v('casa')
    and name in ('Pechuga de pollo', 'Huevos', 'Cebolla', 'Agua del grifo');
insert into t select 'nevera', id from storage_locations
  where household_id = pg_temp.v('casa') and kind = 'fridge';

select pg_temp.login('2');

-- Entradas
select lives_ok($$ select add_stock(pg_temp.k(1), pg_temp.v('pollo'), 0.5, 'kg', pg_temp.v('nevera'),
  pg_temp.today() + 5, 4) $$, 'RF-403: un miembro añade un lote');
select results_eq($$ select quantity, expires_on, unit_cost, location_id from inventory_lots $$,
  $$ select 500.000, pg_temp.today() + 5, 0.008, pg_temp.v('nevera') $$,
  'se guarda en unidad base con su coste por gramo');
select results_eq($$ select type, quantity_delta, created_by from inventory_movements $$,
  $$ select 'entry', 500.000, '00000000-0000-0000-0000-000000000002'::uuid $$,
  'RN-06: la entrada queda registrada con su autora');
select lives_ok($$ select add_stock(pg_temp.k(2), pg_temp.v('cebolla'), 600, 'g') $$,
  'RN-09: se compran cebollas por peso');
select is(pg_temp.lots('cebolla'), '4', 'RN-09: 600 g son 4 cebollas');
select throws_ok($$ select add_stock(pg_temp.k(3), pg_temp.v('pollo'), 1, 'unit') $$,
  'unit_not_convertible', 'RN-09: sin equivalencia no se convierte');
select throws_ok($$ select add_stock(pg_temp.k(3), pg_temp.v('pollo'), 0, 'g') $$,
  'invalid_quantity', 'no admite una cantidad cero');
select throws_ok($$ select add_stock(pg_temp.k(3), pg_temp.v('pollo'), 'NaN', 'g') $$,
  'invalid_quantity', 'no admite NaN');
select throws_ok($$ select add_stock(pg_temp.k(3), pg_temp.v('agua'), 1, 'l') $$,
  'product_not_tracked', 'RF-407: no se añaden productos sin control de stock');

-- RN-23: idempotencia
select is(
  add_stock(pg_temp.k(1), pg_temp.v('pollo'), 0.5, 'kg', pg_temp.v('nevera'), pg_temp.today() + 5, 4)
    ->> 'lot_id',
  (select id::text from inventory_lots where product_id = pg_temp.v('pollo')),
  'RN-23: repetir la operación devuelve el resultado original');
select is(pg_temp.lots('pollo'), '500', 'RN-23: y no tiene efectos nuevos');
select throws_ok($$ select add_stock(pg_temp.k(1), pg_temp.v('pollo'), 9, 'kg') $$, 'key_reused',
  'RN-23: la misma clave no sirve para otra petición');
select throws_ok($$ select consume_stock(pg_temp.k(1), pg_temp.v('pollo'), 1, 'g') $$, 'key_reused',
  'RN-23: ni para otra operación');
select throws_ok($$ select add_stock(null, pg_temp.v('pollo'), 1, 'g') $$, 'missing_key',
  'la clave es obligatoria');

-- RN-04 y RN-05. Lotes: 500 (+5 días), 100 (sin fecha), 200 (+2), 300 (caducado), 50 (+2), 80 (hoy)
select add_stock(pg_temp.k(10), pg_temp.v('pollo'), 100, 'g');
select add_stock(pg_temp.k(11), pg_temp.v('pollo'), 200, 'g', null, pg_temp.today() + 2);
select add_stock(pg_temp.k(12), pg_temp.v('pollo'), 300, 'g', null, pg_temp.today() - 1);
select add_stock(pg_temp.k(13), pg_temp.v('pollo'), 50, 'g', null, pg_temp.today() + 2);
select add_stock(pg_temp.k(14), pg_temp.v('pollo'), 80, 'g', null, pg_temp.today());
select consume_stock(pg_temp.k(20), pg_temp.v('pollo'), 180, 'g');
select is(pg_temp.lots('pollo'), '500,100,100,300,50,0',
  'RN-04: primero lo que caduca hoy, luego el más antiguo de la misma fecha');
select consume_stock(pg_temp.k(21), pg_temp.v('pollo'), 0.66, 'kg');
select is(pg_temp.lots('pollo'), '0,90,0,300,0,0', 'RN-04: lo que no tiene fecha va al final');
select throws_ok($$ select consume_stock(pg_temp.k(22), pg_temp.v('pollo'), 91, 'g') $$,
  'insufficient_stock', 'RN-05: lo caducado no cuenta como disponible');
select is(pg_temp.lots('pollo'), '0,90,0,300,0,0', 'un consumo rechazado no descuenta nada');
select lives_ok($$ select consume_stock(pg_temp.k(22), pg_temp.v('pollo'), 310, 'g',
  p_include_expired => true) $$, 'RN-05: se usa si la persona lo autoriza; la clave rechazada queda libre');
select is(pg_temp.lots('pollo'), '0,80,0,0,0,0', 'RN-05: y entonces es lo primero que se gasta');
select throws_ok($$ select consume_stock(pg_temp.k(23), pg_temp.v('pollo'), 81, 'g',
  p_include_expired => true) $$, 'insufficient_stock', 'RN-03: el stock no baja de cero');

-- Desperdicio de un lote concreto
select add_stock(pg_temp.k(30), pg_temp.v('huevos'), 6, 'unit', null, pg_temp.today() - 3);
select add_stock(pg_temp.k(31), pg_temp.v('huevos'), 12, 'unit', null, pg_temp.today() + 9);
insert into t select 'huevos_nuevos', id from inventory_lots
  where product_id = pg_temp.v('huevos') and quantity = 12;
select lives_ok($$ select consume_stock(pg_temp.k(32), pg_temp.v('huevos'), 2, 'unit', 'waste',
  'spoiled', true, pg_temp.v('huevos_nuevos')) $$, 'RF-404: se tira parte de un lote');
select is(pg_temp.lots('huevos'), '6,10', 'solo cambia ese lote');
select throws_ok($$ select consume_stock(pg_temp.k(33), pg_temp.v('huevos'), 1, 'unit', 'waste') $$,
  '23514', null, 'RF-404: el desperdicio exige motivo');
select throws_ok($$ select consume_stock(pg_temp.k(33), pg_temp.v('huevos'), 1, 'unit', 'entry') $$,
  'invalid_type', 'no se puede colar otro tipo de movimiento');
select throws_ok($$ select consume_stock(pg_temp.k(33), pg_temp.v('pollo'), 1, 'g',
  p_lot_id => pg_temp.v('huevos_nuevos')) $$, 'insufficient_stock',
  'un lote no se gasta como si fuera de otro producto');

-- Ajustes y detalles
select adjust_lot(pg_temp.k(40), pg_temp.v('huevos_nuevos'), 7, 'unit', ' Recuento ');
select results_eq($$ select quantity_delta, reason from inventory_movements where type = 'adjustment' $$,
  $$ values (-3.000, 'Recuento') $$, 'RN-06: el ajuste registra la diferencia');
select adjust_lot(pg_temp.k(41), pg_temp.v('huevos_nuevos'), 7, 'unit');
select is((select count(*)::int from inventory_movements where type = 'adjustment'), 1,
  'ajustar a la misma cantidad no crea movimientos');
select throws_ok($$ select adjust_lot(pg_temp.k(42), pg_temp.v('huevos_nuevos'), -1, 'unit') $$,
  'invalid_quantity', 'RN-03: no se ajusta a una cantidad negativa');
select update_lot_details(pg_temp.v('huevos_nuevos'), pg_temp.v('nevera'));
select results_eq($$ select location_id, expires_on, quantity from inventory_lots
  where id = pg_temp.v('huevos_nuevos') $$, $$ select pg_temp.v('nevera'), null::date, 7.000 $$,
  'los detalles cambian sin tocar la cantidad');

-- Producto con existencias
select throws_ok($$ update products set archived_at = now() where id = pg_temp.v('huevos') $$,
  'product_has_stock', 'no se archiva un producto con existencias');
select throws_ok($$ update products set tracks_inventory = false where id = pg_temp.v('huevos') $$,
  'product_has_stock', 'ni se deja de controlar');
select throws_ok($$ update products set base_unit_code = 'g', display_unit_code = 'g'
  where id = pg_temp.v('huevos') $$, 'unit_locked', 'la unidad base no cambia si hay historial');
select lives_ok($$ update products set display_unit_code = 'kg' where id = pg_temp.v('pollo') $$,
  'sí se puede mostrar en otra unidad de la misma magnitud');

-- RN-06: nadie escribe directamente
select throws_ok('update inventory_lots set quantity = 1', '42501', null, 'no se editan lotes');
select throws_ok('delete from inventory_movements', '42501', null, 'RN-06: no se borran movimientos');
select throws_ok($$ update inventory_movements set reason = 'x' $$, '42501', null,
  'RN-06: no se editan movimientos');
select throws_ok('select * from idempotency_keys', '42501', null, 'las claves no se pueden leer');

-- RN-03 y RN-07: secuencia aleatoria de operaciones
do $$
declare
  v_lot uuid;
begin
  perform setseed(0.42);
  for i in 1..300 loop
    begin
      if random() < 0.35 then
        perform public.add_stock(gen_random_uuid(), pg_temp.v('cebolla'), (random() * 900)::numeric,
          'g', null, pg_temp.today() + (random() * 10 - 3)::int);
      elsif random() < 0.8 then
        perform public.consume_stock(gen_random_uuid(), pg_temp.v('cebolla'),
          (random() * 5)::numeric, 'unit', p_include_expired => random() < 0.3);
      else
        select id into v_lot from public.inventory_lots
          where product_id = pg_temp.v('cebolla') order by random() limit 1;
        perform public.adjust_lot(gen_random_uuid(), v_lot, (random() * 4)::numeric, 'unit');
      end if;
    exception when raise_exception then
      null; -- Un rechazo por falta de existencias también forma parte de la prueba.
    end;
  end loop;
end $$;
select cmp_ok((select count(*)::int from inventory_movements where product_id = pg_temp.v('cebolla')),
  '>', 150, 'la secuencia aleatoria ha hecho cambios');
select is_empty($$ select l.id from inventory_lots l
  left join inventory_movements m on m.lot_id = l.id
  group by l.id having l.quantity <> coalesce(sum(m.quantity_delta), 0) or l.quantity < 0 $$,
  'RN-03 y RN-07: cada lote es la suma de sus movimientos y ninguno es negativo');

-- Una persona ajena no accede a nada
select pg_temp.login('3');
select is_empty('select id from inventory_lots', 'ajena: no ve lotes');
select is_empty('select id from inventory_movements', 'ajena: no ve movimientos');
select throws_ok($$ select add_stock(pg_temp.k(50), pg_temp.v('pollo'), 1, 'g') $$, '42501', null,
  'ajena: no añade');
select throws_ok($$ select consume_stock(pg_temp.k(50), pg_temp.v('pollo'), 1, 'g') $$, '42501', null,
  'ajena: no consume');
select throws_ok($$ select adjust_lot(pg_temp.k(50), pg_temp.v('huevos_nuevos'), 1, 'unit') $$, '42501',
  null, 'ajena: no ajusta');
select throws_ok($$ select update_lot_details(pg_temp.v('huevos_nuevos')) $$, '42501', null,
  'ajena: no cambia detalles');

-- El historial sobrevive a quien lo creó y desaparece con el hogar
select pg_temp.login('2');
select delete_account();
select pg_temp.login('1');
select is((select count(*)::int from inventory_movements where created_by is not null), 0,
  'RF-108: el historial se conserva sin autora');
select lives_ok($$ delete from households where id = pg_temp.v('casa') $$,
  'se elimina el hogar con sus existencias');

select * from finish();
rollback;
