begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(15);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object(
      'sub', '00000000-0000-0000-0000-00000000000' || p_user, 'role', 'authenticated')::text, true);
$$;
grant execute on all functions in schema pg_temp to public;
create temp table t (key text primary key, value uuid);
grant all on t to public;
create function pg_temp.v(p_key text) returns uuid language sql as
  $$ select value from t where key = p_key $$;
grant execute on all functions in schema pg_temp to public;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now()),
  ('00000000-0000-0000-0000-000000000002', 'luis@example.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now());
select pg_temp.login('1');
insert into t values ('casa', create_household('Casa'));

-- Presupuesto (RF-701)
insert into budgets values (pg_temp.v('casa'), '2026-10-01', 300);
insert into budgets values (pg_temp.v('casa'), '2026-10-01', 350)
  on conflict (household_id, month) do update set amount = excluded.amount;
select is((select amount from budgets), 350.00, 'quien es propietario fija y cambia el presupuesto');
select throws_ok($$ insert into budgets values (pg_temp.v('casa'), '2026-11-02', 1) $$, '23514', null, 'siempre es de un mes entero');
select throws_ok($$ insert into budgets values (pg_temp.v('casa'), '2026-11-01', -1) $$, '23514', null, 'y no es negativo');

-- Compras de ejemplo, con totales que no coinciden con las líneas
reset role;
insert into household_members (household_id, user_id, role)
  values (pg_temp.v('casa'), '00000000-0000-0000-0000-000000000002', 'member');
insert into t select 'c' || row_number() over (order by name), id from product_categories
  where household_id = pg_temp.v('casa') limit 2;
insert into t values ('p1', gen_random_uuid()), ('p2', gen_random_uuid()), ('p3', gen_random_uuid());
insert into purchases (id, household_id, purchased_on, total_amount) values
  (pg_temp.v('p1'), pg_temp.v('casa'), '2026-10-05', 20.10),
  (pg_temp.v('p2'), pg_temp.v('casa'), '2026-10-05', 10.20),
  (pg_temp.v('p3'), pg_temp.v('casa'), '2026-11-01', 5);
insert into purchase_items (household_id, purchase_id, description, category_id, line_total) values
  (pg_temp.v('casa'), pg_temp.v('p1'), 'a', pg_temp.v('c1'), 4),
  (pg_temp.v('casa'), pg_temp.v('p1'), 'b', pg_temp.v('c2'), 9),
  (pg_temp.v('casa'), pg_temp.v('p1'), 'sin precio', pg_temp.v('c2'), null),
  (pg_temp.v('casa'), pg_temp.v('p2'), 'c', pg_temp.v('c1'), 6),
  (pg_temp.v('casa'), pg_temp.v('p2'), 'd', null, 2),
  (pg_temp.v('casa'), pg_temp.v('p3'), 'e', pg_temp.v('c1'), 5);

select pg_temp.login('2');
select is((select count(*) from budgets), 1::bigint, 'cualquier miembro ve el presupuesto');
select throws_ok($$ insert into budgets values (pg_temp.v('casa'), '2026-12-01', 1) $$, '42501', null, 'pero no lo fija');
update budgets set amount = 1;
delete from budgets;
select is((select amount from budgets), 350.00, 'ni lo cambia ni lo quita');

-- Gasto (RF-703 y RF-705)
select results_eq($$ select * from spending_by_day(pg_temp.v('casa'), '2026-10-01', '2026-11-01') $$,
  $$ values ('2026-10-05'::date, 30.30), ('2026-11-01'::date, 5.00) $$, 'suma los tiques de cada día');
select results_eq($$ select * from spending_by_day(pg_temp.v('casa'), '2026-10-05', '2026-10-31') $$,
  $$ values ('2026-10-05'::date, 30.30) $$, 'con ambos extremos incluidos');
select results_eq($$ select category_id, total from spending_by_category(pg_temp.v('casa'), '2026-10-01', '2026-10-31') $$,
  $$ values (pg_temp.v('c1'), 10.00), (pg_temp.v('c2'), 9.00), (null::uuid, 2.00) $$, 'y las líneas de cada categoría');
select isnt((select name from spending_by_category(pg_temp.v('casa'), '2026-11-01', '2026-11-30')), null, 'con su nombre');

-- Otro hogar
select pg_temp.login('3');
select is_empty('select * from budgets', 'nadie de fuera ve el presupuesto');
select is_empty($$ select * from spending_by_day(pg_temp.v('casa'), '2026-01-01', '2026-12-31') $$, 'ni el gasto');
select is_empty($$ select * from spending_by_category(pg_temp.v('casa'), '2026-01-01', '2026-12-31') $$, 'ni las categorías');
select throws_ok($$ insert into budgets values (pg_temp.v('casa'), '2026-12-01', 1) $$, '42501', null, 'ni puede fijarlo');

select pg_temp.login('1');
delete from budgets;
select is_empty('select * from budgets', 'quien es propietario puede quitarlo');
select * from finish();
rollback;
