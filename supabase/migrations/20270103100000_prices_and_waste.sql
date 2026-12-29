-- Fase 6: precios por producto y desperdicio. Solo lectura, con los permisos de quien llama.

/*
  RF-704: cada precio pagado, por unidad base para poder comparar formatos. Sin cantidad o sin
  importe no hay precio, y lo regalado no cuenta como uno.
*/
create view public.product_prices with (security_invoker = true) as
select i.household_id, i.product_id, i.id as purchase_item_id, p.id as purchase_id,
  p.purchased_on, p.store_name, i.line_total / i.base_quantity as unit_price,
  row_number() over (partition by i.product_id
    order by p.purchased_on desc, p.created_at desc, i.id) as recency
from public.purchase_items i
join public.purchases p on p.household_id = i.household_id and p.id = i.purchase_id
where i.product_id is not null and i.line_total > 0 and i.base_quantity is not null;
revoke all on public.product_prices from public, anon, authenticated;
grant select on public.product_prices to authenticated;

/*
  RF-706: lo tirado cada mes, por producto y motivo, con el coste que tenía cada lote.
  unvalued_quantity es la parte de la que no se sabe lo que costó.
*/
create function public.waste_by_month(p_household_id uuid, p_from date, p_to date)
returns table (
  month date, product_id uuid, product_name text, display_unit_code text, category_name text,
  reason text, quantity numeric, value numeric, unvalued_quantity numeric)
language sql stable
set search_path = ''
as $$
  select date_trunc('month', m.created_at at time zone h.timezone)::date, p.id, p.name,
    p.display_unit_code, c.name, m.reason, -sum(m.quantity_delta),
    round(coalesce(-sum(m.quantity_delta * m.unit_cost), 0), 2),
    coalesce(-sum(m.quantity_delta) filter (where m.unit_cost is null), 0)
  from public.inventory_movements m
  join public.households h on h.id = m.household_id
  join public.products p on p.household_id = m.household_id and p.id = m.product_id
  left join public.product_categories c on c.household_id = p.household_id and c.id = p.category_id
  where m.household_id = p_household_id and m.type = 'waste'
    and m.created_at >= p_from::timestamp at time zone h.timezone
    and m.created_at < (p_to + 1)::timestamp at time zone h.timezone
  group by 1, p.id, p.name, p.display_unit_code, c.name, m.reason
  having -sum(m.quantity_delta) > 0
  order by 1, 8 desc, p.name;
$$;
revoke execute on function public.waste_by_month(uuid, date, date) from public, anon;
grant execute on function public.waste_by_month(uuid, date, date) to authenticated;
