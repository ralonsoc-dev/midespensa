import { Injectable, inject } from '@angular/core';
import { unwrap } from '@core/errors/app-error';
import { SUPABASE } from '@core/supabase/supabase.client';
import { UnitCode } from '@shared/domain/units';
import { PricePoint, ProductPrice, priceChange } from '../domain/price';
import { Waste } from '../domain/waste';
import { Budget, CategoryTotal, DayTotal, Period } from '../domain/spending';

const PRICE_COLUMNS = 'purchase_item_id, purchase_id, purchased_on, store_name, unit_price';

@Injectable({ providedIn: 'root' })
export class FinanceRepository {
  private readonly supabase = inject(SUPABASE);

  async byDay(householdId: string, { from, to }: Period): Promise<DayTotal[]> {
    return unwrap(
      await this.supabase.rpc('spending_by_day', {
        p_household_id: householdId,
        p_from: from,
        p_to: to,
      }),
    );
  }

  async byCategory(householdId: string, { from, to }: Period): Promise<CategoryTotal[]> {
    const rows = unwrap(
      await this.supabase.rpc('spending_by_category', {
        p_household_id: householdId,
        p_from: from,
        p_to: to,
      }),
    );
    return rows.map((row) => ({ name: row.name as string | null, total: row.total }));
  }

  async budgets(householdId: string): Promise<Budget[]> {
    return unwrap(
      await this.supabase.from('budgets').select('month, amount').eq('household_id', householdId),
    );
  }

  /** El último precio de cada producto y cuánto ha cambiado. */
  async prices(householdId: string): Promise<ProductPrice[]> {
    const rows = unwrap(
      await this.supabase
        .from('product_prices')
        .select(`${PRICE_COLUMNS}, product_id, recency, products(name, display_unit_code)`)
        .eq('household_id', householdId)
        .lte('recency', 2),
    );
    const previous = new Map(
      rows.filter((r) => r.recency === 2).map((r) => [r.product_id, toPoint(r).price]),
    );
    return rows
      .filter((row) => row.recency === 1)
      .map((row) => {
        const last = toPoint(row);
        return {
          id: row.product_id ?? '',
          name: row.products?.name ?? '',
          unit: row.products?.display_unit_code as UnitCode,
          last,
          change: priceChange(last.price, previous.get(row.product_id)),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  /** De la compra más reciente a la más antigua. */
  async priceHistory(householdId: string, productId: string): Promise<PricePoint[]> {
    const rows = unwrap(
      await this.supabase
        .from('product_prices')
        .select(PRICE_COLUMNS)
        .eq('household_id', householdId)
        .eq('product_id', productId)
        .order('recency')
        .limit(100),
    );
    return rows.map(toPoint);
  }

  async waste(householdId: string, { from, to }: Period): Promise<Waste[]> {
    const rows = unwrap(
      await this.supabase.rpc('waste_by_month', {
        p_household_id: householdId,
        p_from: from,
        p_to: to,
      }),
    );
    return rows.map((row) => ({
      month: row.month,
      productId: row.product_id,
      name: row.product_name,
      unit: row.display_unit_code as UnitCode,
      category: row.category_name as string | null,
      reason: row.reason,
      quantity: row.quantity,
      value: row.value,
      unvalued: row.unvalued_quantity,
    }));
  }

  async setBudget(householdId: string, { month, amount }: Budget): Promise<void> {
    unwrap(
      await this.supabase.from('budgets').upsert({ household_id: householdId, month, amount }),
    );
  }

  async removeBudget(householdId: string, month: string): Promise<void> {
    unwrap(
      await this.supabase
        .from('budgets')
        .delete()
        .eq('household_id', householdId)
        .eq('month', month),
    );
  }
}

function toPoint(row: {
  purchase_item_id: string;
  purchase_id: string;
  purchased_on: string;
  store_name: string | null;
  unit_price: number | null;
}): PricePoint {
  return {
    id: row.purchase_item_id,
    purchaseId: row.purchase_id,
    date: row.purchased_on,
    store: row.store_name,
    price: row.unit_price ?? 0,
  };
}
