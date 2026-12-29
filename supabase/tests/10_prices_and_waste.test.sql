begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(10);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object(
      'sub', '00000000-0000-0000-0000-00000000000' || p_user, 'role', 'authenticated')::text, true);
$$;
create temp table t (key text primary key, value uuid);
grant all on t to public;
create function pg_temp.v(p_key text) returns uuid language sql as
  $$ select value from t where key = p_key $$;
grant execute on all functions in schema pg_temp to public;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa'));
insert into t select case name when 'Arroz' then 'arroz' else 'cebolla' end, id from products
  where household_id = pg_temp.v('casa') and name in ('Arroz', 'Cebolla');

reset role;
insert into t select 'p' || n, gen_random_uuid() from generate_series(1, 3) n;
insert into purchases (id, household_id, purchased_on, store_name, total_amount) values
  (pg_temp.v('p1'), pg_temp.v('casa'), '2026-10-05', 'A', 9),
  (pg_temp.v('p2'), pg_temp.v('casa'), '2026-11-05', 'B', 9),
  (pg_temp.v('p3'), pg_temp.v('casa'), '2026-11-20', 'A', 9);
insert into purchase_items
  (household_id, purchase_id, product_id, description, quantity, unit_code, base_quantity, line_total)
values
  (pg_temp.v('casa'), pg_temp.v('p1'), pg_temp.v('arroz'), null, 1, 'kg', 1000, 2),
  (pg_temp.v('casa'), pg_temp.v('p2'), pg_temp.v('arroz'), null, 500, 'g', 500, 1.5),
  (pg_temp.v('casa'), pg_temp.v('p3'), pg_temp.v('arroz'), null, 1, 'kg', 1000, null),
  (pg_temp.v('casa'), pg_temp.v('p3'), pg_temp.v('arroz'), null, 1, 'kg', 1000, 0),
  (pg_temp.v('casa'), pg_temp.v('p3'), null, 'pilas', null, null, null, 3);

-- Un lote con coste, otro sin él, y desperdicio a ambos lados del cambio de mes en Madrid
insert into t select 'l' || n, gen_random_uuid() from generate_series(1, 2) n;
insert into inventory_lots (id, household_id, product_id, quantity, unit_cost) values
  (pg_temp.v('l1'), pg_temp.v('casa'), pg_temp.v('arroz'), 5000, 0.002),
  (pg_temp.v('l2'), pg_temp.v('casa'), pg_temp.v('arroz'), 5000, null);
insert into inventory_movements
  (household_id, product_id, lot_id, type, quantity_delta, unit_cost, reason, created_at)
values
  (pg_temp.v('casa'), pg_temp.v('arroz'), pg_temp.v('l1'), 'waste', -500, 0.002, 'expired', '2026-10-31 22:30Z'),
  (pg_temp.v('casa'), pg_temp.v('arroz'), pg_temp.v('l1'), 'waste', -1000, 0.002, 'expired', '2026-10-31 23:30Z'),
  (pg_temp.v('casa'), pg_temp.v('arroz'), pg_temp.v('l2'), 'waste', -300, null, 'expired', '2026-11-10 10:00Z'),
  (pg_temp.v('casa'), pg_temp.v('arroz'), pg_temp.v('l1'), 'waste', -100, 0.002, 'not_liked', '2026-11-30 22:59Z'),
  (pg_temp.v('casa'), pg_temp.v('arroz'), pg_temp.v('l1'), 'consumption', -100, 0.002, null, '2026-11-10 10:00Z');

select pg_temp.login('1');
select results_eq($$ select purchased_on, store_name, unit_price::numeric(9, 4), recency from product_prices order by recency $$,
  $$ values ('2026-11-05'::date, 'B', 0.0030::numeric(9, 4), 1::bigint), ('2026-10-05'::date, 'A', 0.0020::numeric(9, 4), 2::bigint) $$,
  'RF-704: precio por unidad base, del más reciente al más antiguo');
select is((select count(*) from product_prices where purchase_id = pg_temp.v('p3')), 0::bigint,
  'sin importe, regalado o sin producto no hay precio');
select throws_ok('delete from product_prices', '55000', null, 'los precios solo se leen');

select results_eq($$ select month, reason, quantity, value, unvalued_quantity
    from waste_by_month(pg_temp.v('casa'), '2026-10-01', '2026-11-30') order by month, reason $$,
  $$ values ('2026-10-01'::date, 'expired', 500::numeric, 1.00, 0::numeric),
    ('2026-11-01'::date, 'expired', 1300::numeric, 2.00, 300::numeric),
    ('2026-11-01'::date, 'not_liked', 100::numeric, 0.20, 0::numeric) $$,
  'RF-706: cantidad y valor por mes y motivo, con la hora del hogar');
select is((select sum(quantity) from waste_by_month(pg_temp.v('casa'), '2026-11-01', '2026-11-30')), 1400::numeric,
  'solo las fechas pedidas, con ambos extremos');
select isnt((select category_name from waste_by_month(pg_temp.v('casa'), '2026-10-01', '2026-10-31')), null, 'con su categoría');
select is((select display_unit_code from waste_by_month(pg_temp.v('casa'), '2026-10-01', '2026-10-31')),
  (select display_unit_code from products where id = pg_temp.v('arroz')), 'y su unidad');
select is_empty($$ select * from waste_by_month(pg_temp.v('casa'), '2027-01-01', '2027-01-31') $$, 'un mes sin nada queda vacío');

select pg_temp.login('3');
select is_empty('select * from product_prices', 'nadie de fuera ve los precios');
select is_empty($$ select * from waste_by_month(pg_temp.v('casa'), '2026-01-01', '2026-12-31') $$, 'ni el desperdicio');
select * from finish();
rollback;
