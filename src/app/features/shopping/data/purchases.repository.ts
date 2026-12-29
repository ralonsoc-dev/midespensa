import { Injectable, inject } from '@angular/core';
import { unwrap } from '@core/errors/app-error';
import { SUPABASE } from '@core/supabase/supabase.client';
import { UnitCode } from '@shared/domain/units';
import { Purchase, PurchaseFilters, PurchaseSummary } from '../domain/purchase';

export interface PurchaseRequest {
  store: string;
  date: string;
  total: number;
  lines: PurchaseRequestLine[];
}

export interface PurchaseRequestLine {
  itemId: string;
  quantity: number | null;
  unit: string;
  price: number | null;
  locationId: string;
  expiresOn: string;
}

export interface PurchaseChanges extends Omit<PurchaseRequest, 'lines'> {
  lines: { id: string; price: number | null }[];
}

@Injectable({ providedIn: 'root' })
export class PurchasesRepository {
  private readonly supabase = inject(SUPABASE);

  /** RF-606. Devuelve la compra creada; repetir con la misma clave devuelve la misma (RN-23). */
  async confirm(key: string, listId: string, purchase: PurchaseRequest): Promise<string> {
    const result = unwrap(
      await this.supabase.rpc('confirm_purchase', {
        p_key: key,
        p_list_id: listId,
        p_store_name: purchase.store.trim(),
        p_purchased_on: purchase.date,
        p_total: purchase.total,
        p_items: purchase.lines.map((line) => ({ item_id: line.itemId, ...toItem(line) })),
      }),
    );
    return (result as { purchase_id: string }).purchase_id;
  }

  /** RF-702: sin lista. Sin líneas, solo anota el gasto. */
  async register(
    key: string,
    householdId: string,
    purchase: Omit<PurchaseRequest, 'lines'> & {
      lines: (PurchaseRequestLine & { productId: string | null; name: string })[];
    },
  ): Promise<string> {
    const result = unwrap(
      await this.supabase.rpc('register_purchase', {
        p_key: key,
        p_household_id: householdId,
        p_store_name: purchase.store.trim(),
        p_purchased_on: purchase.date,
        p_total: purchase.total,
        p_items: purchase.lines.map((line) => ({
          ...(line.productId ? { product_id: line.productId } : { description: line.name }),
          ...toItem(line),
        })),
      }),
    );
    return (result as { purchase_id: string }).purchase_id;
  }

  /** RF-707. Las cantidades no cambian aquí: se ajustan en la despensa. */
  async update(id: string, changes: PurchaseChanges): Promise<void> {
    unwrap(
      await this.supabase.rpc('update_purchase', {
        p_purchase_id: id,
        p_store_name: changes.store.trim(),
        p_purchased_on: changes.date,
        p_total: changes.total,
        p_prices: changes.lines.map((line) => ({ id: line.id, line_total: line.price })),
      }),
    );
  }

  /** De la más reciente a la más antigua. */
  async list(
    householdId: string,
    filters: PurchaseFilters,
    offset: number,
    limit: number,
  ): Promise<PurchaseSummary[]> {
    let query = this.supabase
      .from('purchases')
      .select('id, store_name, purchased_on, total_amount, purchase_items(count)')
      .eq('household_id', householdId);
    if (filters.store) query = query.eq('store_name', filters.store);
    if (filters.from) query = query.gte('purchased_on', filters.from);
    if (filters.to) query = query.lte('purchased_on', filters.to);
    const rows = unwrap(
      await query
        .order('purchased_on', { ascending: false })
        .order('created_at', { ascending: false })
        .order('id')
        .range(offset, offset + limit - 1),
    );
    return rows.map((row) => ({
      id: row.id,
      store: row.store_name,
      date: row.purchased_on,
      total: row.total_amount,
      lines: row.purchase_items[0]?.count ?? 0,
    }));
  }

  /** null si no existe o es de otro hogar. */
  async get(householdId: string, id: string): Promise<Purchase | null> {
    const { data, error, status } = await this.supabase
      .from('purchases')
      .select(
        'id, store_name, purchased_on, total_amount, profiles(display_name), purchase_items(id, description, quantity, unit_code, line_total, products(name))',
      )
      .eq('household_id', householdId)
      .eq('id', id);
    const row = unwrap({ data, error, status })[0];
    return row
      ? {
          id: row.id,
          store: row.store_name,
          date: row.purchased_on,
          total: row.total_amount,
          author: row.profiles?.display_name ?? null,
          lines: row.purchase_items
            .map((line) => ({
              id: line.id,
              name: line.products?.name ?? line.description ?? '',
              quantity: line.quantity,
              unit: line.unit_code as UnitCode | null,
              price: line.line_total,
            }))
            .sort((a, b) => a.name.localeCompare(b.name, 'es')),
        }
      : null;
  }

  /** Supermercados de las últimas compras, para no volver a escribirlos. */
  async stores(householdId: string): Promise<string[]> {
    const rows = unwrap(
      await this.supabase
        .from('purchases')
        .select('store_name')
        .eq('household_id', householdId)
        .not('store_name', 'is', null)
        .order('purchased_on', { ascending: false })
        .limit(500),
    );
    const names = new Set(rows.flatMap((row) => row.store_name ?? []));
    return [...names].sort((a, b) => a.localeCompare(b, 'es'));
  }
}

function toItem(line: PurchaseRequestLine) {
  return {
    quantity: line.quantity,
    unit_code: line.quantity === null ? null : line.unit,
    line_total: line.price,
    location_id: line.locationId || null,
    expires_on: line.expiresOn || null,
  };
}
