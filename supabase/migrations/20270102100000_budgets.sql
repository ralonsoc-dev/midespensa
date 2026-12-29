-- Fase 6: presupuesto mensual y gasto.

create table public.budgets (
  household_id uuid not null references public.households (id) on delete cascade,
  -- Primer día del mes. Vale también para los siguientes hasta que haya otro (RF-701).
  month date not null check (extract(day from month) = 1 and month between '2000-01-01' and '2100-12-01'),
  amount numeric(10, 2) not null check (amount between 0 and 1000000),
  primary key (household_id, month)
);
alter table public.budgets enable row level security;
grant select, insert, update, delete on public.budgets to authenticated;
create policy "leer presupuestos del hogar" on public.budgets for select to authenticated
  using (household_id in (select private.my_household_ids()));
create policy "añadir presupuestos en propiedad" on public.budgets for insert to authenticated
  with check (household_id in (select private.my_owned_household_ids()));
create policy "cambiar presupuestos en propiedad" on public.budgets for update to authenticated
  using (household_id in (select private.my_owned_household_ids()))
  with check (household_id in (select private.my_owned_household_ids()));
create policy "quitar presupuestos en propiedad" on public.budgets for delete to authenticated
  using (household_id in (select private.my_owned_household_ids()));

/* Las dos se ejecutan con los permisos de quien llama: la RLS deja fuera otros hogares. */

/* RF-703: lo gastado cada día con compras. Cuenta el total del tique (RN-25). */
create function public.spending_by_day(p_household_id uuid, p_from date, p_to date)
returns table (day date, total numeric)
language sql stable
set search_path = ''
as $$
  select purchased_on, sum(total_amount) from public.purchases
  where household_id = p_household_id and purchased_on between p_from and p_to
  group by purchased_on
  order by purchased_on;
$$;

/* RF-705: lo desglosado, con la categoría que tenía cada producto al comprarlo. */
create function public.spending_by_category(p_household_id uuid, p_from date, p_to date)
returns table (category_id uuid, name text, total numeric)
language sql stable
set search_path = ''
as $$
  select c.id, c.name, sum(i.line_total)
  from public.purchases p
  join public.purchase_items i on i.household_id = p.household_id and i.purchase_id = p.id
  left join public.product_categories c
    on c.household_id = i.household_id and c.id = i.category_id
  where p.household_id = p_household_id and p.purchased_on between p_from and p_to
    and i.line_total > 0
  group by c.id, c.name
  order by sum(i.line_total) desc, c.name;
$$;

revoke execute on function public.spending_by_day(uuid, date, date),
  public.spending_by_category(uuid, date, date) from public, anon;
grant execute on function public.spending_by_day(uuid, date, date),
  public.spending_by_category(uuid, date, date) to authenticated;
