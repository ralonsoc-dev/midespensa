begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(47);

create function pg_temp.login(p_user text) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object(
      'sub', '00000000-0000-0000-0000-00000000000' || p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.logout() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
grant execute on function pg_temp.login(text), pg_temp.logout() to public;
create temp table t (key text primary key, value text);
grant all on t to public;

-- 1 Ana (propietaria), 2 Bea (invitada), 3 Carla (ajena), 4 Dani (correo sin confirmar)
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'ana@example.test', now(), '{"display_name":" Ana "}'),
  ('00000000-0000-0000-0000-000000000002', 'Bea@example.test', now(), '{"display_name":"Bea"}'),
  ('00000000-0000-0000-0000-000000000003', 'carla@example.test', now(), '{}'),
  ('00000000-0000-0000-0000-000000000004', 'dani@example.test', null, '{"display_name":"Dani"}');
select results_eq('select display_name from profiles where id::text like ''00000000-0000-0000-0000-%'' order by id',
  array['Ana', 'Bea', 'Sin nombre', 'Dani'],
  'el perfil se crea al registrarse, sin usar el correo');

-- Creación
select pg_temp.login('1');
insert into t values ('casa', create_household('  Casa  '));
select is((select name from households), 'Casa', 'se crea el hogar con el nombre limpio');
select is((select role from household_members), 'owner', 'quien crea el hogar es propietario');
select is((select last_household_id::text from profiles), (select value from t where key = 'casa'),
  'el hogar nuevo queda activo');
select throws_ok($$ select create_household('   ') $$, '23514', null, 'no admite nombre vacío');
insert into user_food_preferences (household_id, kind, allergen_code)
  select value::uuid, 'allergy', 'nuts' from t where key = 'casa';
insert into t select 'inv', token from create_invitation((select value::uuid from t where key = 'casa'));
insert into t select 'inv_email', token from create_invitation(
  (select value::uuid from t where key = 'casa'), ' DANI@example.test ');
insert into t select 'inv_id', invitation_id::text from create_invitation(
  (select value::uuid from t where key = 'casa'));
select throws_ok('select token_hash from household_invitations', '42501', null,
  'ni la propietaria puede leer el hash');
select pg_temp.logout();
select is((select count(*)::int from household_invitations i join t on i.token_hash = t.value), 0,
  'el token no se guarda en claro');

-- Una persona ajena no puede hacer nada
select pg_temp.login('3');
insert into t values ('casa_carla', create_household('Casa de Carla'));
select is((select count(*)::int from households), 1, 'ajena: solo ve su hogar');
select is((select count(*)::int from household_members), 1, 'ajena: no ve otros miembros');
select is((select count(*)::int from profiles), 1, 'ajena: no ve otros perfiles');
select is_empty('select id from household_invitations', 'ajena: no ve invitaciones');
select is_empty('select id from user_food_preferences', 'ajena: no ve preferencias');
select is_empty($$ update households set name = 'x' where id = (select value::uuid from t where key = 'casa') returning id $$,
  'ajena: no edita el hogar');
select is_empty($$ delete from households where id = (select value::uuid from t where key = 'casa') returning id $$,
  'ajena: no borra el hogar');
select is_empty($$ update profiles set display_name = 'x' where id <> auth.uid() returning id $$,
  'ajena: no edita otros perfiles');
select is_empty('delete from user_food_preferences returning id', 'ajena: no borra preferencias');
select throws_ok($$ insert into user_food_preferences (household_id, kind, value)
  select value::uuid, 'diet', 'x' from t where key = 'casa' $$, '42501', null,
  'ajena: no añade preferencias');
select throws_ok($$ insert into household_members values
  ((select value::uuid from t where key = 'casa'), auth.uid(), 'owner') $$, '42501', null,
  'ajena: no se añade como miembro');
select throws_ok($$ insert into households (name) values ('x') $$, '42501', null,
  'los hogares solo se crean con la función');
select throws_ok($$ insert into household_invitations (household_id, token_hash, expires_at) values
  ((select value::uuid from t where key = 'casa'), 'x', now()) $$, '42501', null,
  'ajena: no inserta invitaciones');
select throws_ok($$ update profiles set last_household_id = (select value::uuid from t where key = 'casa') $$,
  '42501', null, 'ajena: no activa un hogar que no es suyo');
select throws_ok($$ select create_invitation((select value::uuid from t where key = 'casa')) $$,
  '42501', 'not_allowed', 'ajena: no invita');
select throws_ok($$ select revoke_invitation((select value::uuid from t where key = 'inv_id')) $$,
  '42501', 'not_allowed', 'ajena: no revoca');
select throws_ok($$ select change_member_role((select value::uuid from t where key = 'casa'), auth.uid(), 'owner') $$,
  '42501', 'not_allowed', 'ajena: no cambia roles');
select throws_ok($$ select remove_member((select value::uuid from t where key = 'casa'), '00000000-0000-0000-0000-000000000001') $$,
  '42501', 'not_allowed', 'ajena: no expulsa');
select throws_ok($$ select accept_invitation('inventado') $$, 'P0001', 'invitation_invalid',
  'un token inventado no sirve');
select throws_ok($$ select accept_invitation((select value from t where key = 'inv_email')) $$,
  'P0001', 'invitation_other_email', 'la invitación con correo no sirve a otra persona');
select pg_temp.login('4');
select throws_ok($$ select accept_invitation((select value from t where key = 'inv_email')) $$,
  'P0001', 'invitation_other_email', 'ni a un correo sin confirmar');

-- Aceptación
select pg_temp.login('2');
select results_eq($$ select household_name, already_member from preview_invitation((select value from t where key = 'inv')) $$,
  $$ values ('Casa'::text, false) $$, 'se ve a qué hogar invita');
select is(accept_invitation((select value from t where key = 'inv'))::text,
  (select value from t where key = 'casa'), 'la invitación añade al hogar');
select lives_ok($$ select accept_invitation((select value from t where key = 'inv')) $$,
  'repetir la aceptación no da error');
select results_eq('select user_id::text, role from household_members order by role', $$ values
  ('00000000-0000-0000-0000-000000000002', 'member'), ('00000000-0000-0000-0000-000000000001', 'owner') $$,
  'hay una sola membresía por persona, como miembro');
select is((select count(*)::int from profiles), 2, 've los perfiles de su hogar');
select is((select count(*)::int from user_food_preferences), 1, 've las preferencias de su hogar');
select is_empty('delete from user_food_preferences returning id', 'no borra preferencias de otra persona');
select is_empty($$ update households set name = 'x' returning id $$, 'un miembro no edita el hogar');
select is_empty('delete from households returning id', 'un miembro no elimina el hogar');
select throws_ok($$ select create_invitation((select value::uuid from t where key = 'casa')) $$,
  '42501', 'not_allowed', 'un miembro no invita');
select pg_temp.login('3');
select throws_ok($$ select accept_invitation((select value from t where key = 'inv')) $$,
  'P0001', 'invitation_used', 'la invitación sirve una sola vez');

-- Revocación y caducidad
select pg_temp.login('1');
insert into t select 'inv_rev', token from create_invitation((select value::uuid from t where key = 'casa'));
insert into t select 'inv_exp', token from create_invitation((select value::uuid from t where key = 'casa'));
select revoke_invitation(id) from household_invitations order by created_at, id;
select pg_temp.logout();
update household_invitations set revoked_at = null, expires_at = now() - interval '1 second'
  where token_hash = encode(sha256(convert_to((select value from t where key = 'inv_exp'), 'UTF8')), 'hex');
select pg_temp.login('3');
select throws_ok($$ select accept_invitation((select value from t where key = 'inv_rev')) $$,
  'P0001', 'invitation_invalid', 'una invitación revocada no sirve');
select throws_ok($$ select accept_invitation((select value from t where key = 'inv_exp')) $$,
  'P0001', 'invitation_expired', 'una invitación caducada no sirve');

-- Siempre queda un propietario
select pg_temp.login('1');
select throws_ok($$ select leave_household((select value::uuid from t where key = 'casa')) $$,
  'P0001', 'last_owner', 'la única propietaria no puede irse');
select throws_ok('select delete_account()', 'P0001', 'last_owner',
  'ni eliminar su cuenta');
select change_member_role((select value::uuid from t where key = 'casa'),
  '00000000-0000-0000-0000-000000000002', 'owner');
select lives_ok('select delete_account()', 'puede eliminar su cuenta tras traspasar el hogar');
select pg_temp.logout();
select is((select count(*)::int from profiles where id = '00000000-0000-0000-0000-000000000001')
  + (select count(*)::int from user_food_preferences
    where user_id = '00000000-0000-0000-0000-000000000001'), 0, 'se borran su perfil y sus preferencias');

-- Expulsión y borrado
select pg_temp.login('2');
select lives_ok($$ delete from households where id = (select value::uuid from t where key = 'casa') $$,
  'una propietaria elimina el hogar completo');
select is((select last_household_id from profiles where id = auth.uid()), null,
  'y deja de ser su hogar activo');

select * from finish();
rollback;
