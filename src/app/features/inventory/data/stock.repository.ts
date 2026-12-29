import { Injectable, inject } from '@angular/core';
import { unwrap } from '@core/errors/app-error';
import { SUPABASE } from '@core/supabase/supabase.client';
import { addDays } from '@shared/domain/dates';
import { UnitCode } from '@shared/domain/units';
import { Movement, MovementFilters, MovementType } from '../domain/movement';
import { Lot } from '../domain/stock';

export interface Amount {
  quantity: number;
  unit: string;
}

/** `key` identifica la operación: al reintentar con la misma no se repite el efecto (RN-23). */
@Injectable({ providedIn: 'root' })
export class StockRepository {
  private readonly supabase = inject(SUPABASE);

  /** Lotes con existencias, en el orden en que se gastan. */
  async lots(householdId: string, productId?: string): Promise<Lot[]> {
    let query = this.supabase
      .from('inventory_lots')
      .select('id, product_id, location_id, quantity, expires_on')
      .eq('household_id', householdId)
      .gt('quantity', 0);
    if (productId) query = query.eq('product_id', productId);
    const rows = unwrap(
      await query.order('expires_on', { nullsFirst: false }).order('created_at').order('id'),
    );
    return rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      locationId: row.location_id,
      quantity: row.quantity,
      expiresOn: row.expires_on,
    }));
  }

  async add(
    key: string,
    productId: string,
    amount: Amount,
    details: { locationId: string; expiresOn: string; cost: number | null },
  ): Promise<void> {
    unwrap(
      await this.supabase.rpc('add_stock', {
        p_key: key,
        p_product_id: productId,
        p_quantity: amount.quantity,
        p_unit_code: amount.unit,
        ...(details.locationId ? { p_location_id: details.locationId } : {}),
        ...(details.expiresOn ? { p_expires_on: details.expiresOn } : {}),
        ...(details.cost === null ? {} : { p_total_cost: details.cost }),
      }),
    );
  }

  async consume(
    key: string,
    productId: string,
    amount: Amount,
    includeExpired: boolean,
  ): Promise<void> {
    unwrap(
      await this.supabase.rpc('consume_stock', {
        p_key: key,
        p_product_id: productId,
        p_quantity: amount.quantity,
        p_unit_code: amount.unit,
        p_include_expired: includeExpired,
      }),
    );
  }

  async waste(key: string, lot: Lot, amount: Amount, reason: string): Promise<void> {
    unwrap(
      await this.supabase.rpc('consume_stock', {
        p_key: key,
        p_product_id: lot.productId,
        p_quantity: amount.quantity,
        p_unit_code: amount.unit,
        p_type: 'waste',
        p_reason: reason,
        p_include_expired: true,
        p_lot_id: lot.id,
      }),
    );
  }

  async adjust(key: string, lotId: string, amount: Amount, reason: string): Promise<void> {
    unwrap(
      await this.supabase.rpc('adjust_lot', {
        p_key: key,
        p_lot_id: lotId,
        p_quantity: amount.quantity,
        p_unit_code: amount.unit,
        ...(reason ? { p_reason: reason } : {}),
      }),
    );
  }

  async updateLot(lotId: string, locationId: string, expiresOn: string): Promise<void> {
    unwrap(
      await this.supabase.rpc('update_lot_details', {
        p_lot_id: lotId,
        ...(locationId ? { p_location_id: locationId } : {}),
        ...(expiresOn ? { p_expires_on: expiresOn } : {}),
      }),
    );
  }

  /** Del más reciente al más antiguo, a partir de `before`. */
  async movements(
    householdId: string,
    filters: MovementFilters,
    limit: number,
    before?: string,
  ): Promise<Movement[]> {
    let query = this.supabase
      .from('inventory_movements')
      .select(
        'id, product_id, type, quantity_delta, reason, created_at, reverses_movement_id, products(name, display_unit_code), profiles(display_name), meal_plan_entries(title, recipes(title)), purchase_items(purchases(id, store_name))',
      )
      .eq('household_id', householdId);
    if (filters.productId) query = query.eq('product_id', filters.productId);
    if (filters.type) query = query.eq('type', filters.type);
    if (filters.userId) query = query.eq('created_by', filters.userId);
    if (filters.from) query = query.gte('created_at', startOfDay(filters.from));
    if (filters.to) query = query.lt('created_at', startOfDay(addDays(filters.to, 1)));
    if (before) query = query.lt('created_at', before);
    const rows = unwrap(await query.order('created_at', { ascending: false }).limit(limit));
    return rows.map((row) => ({
      id: row.id,
      productId: row.product_id,
      productName: row.products.name,
      unit: row.products.display_unit_code as UnitCode,
      type: row.type as MovementType,
      quantity: row.quantity_delta,
      reason: row.reason,
      meal: row.meal_plan_entries?.title ?? row.meal_plan_entries?.recipes?.title ?? null,
      purchase: row.purchase_items && {
        id: row.purchase_items.purchases.id,
        store: row.purchase_items.purchases.store_name,
      },
      reversal: row.reverses_movement_id !== null,
      author: row.profiles?.display_name ?? null,
      createdAt: row.created_at,
    }));
  }

  async people(householdId: string): Promise<{ id: string; name: string }[]> {
    const rows = unwrap(
      await this.supabase
        .from('household_members')
        .select('user_id, profiles(display_name)')
        .eq('household_id', householdId)
        .order('created_at'),
    );
    return rows.map((row) => ({ id: row.user_id, name: row.profiles.display_name }));
  }
}

/** Medianoche en la zona del dispositivo, la misma con la que se muestran las horas. */
function startOfDay(date: string): string {
  return new Date(`${date}T00:00`).toISOString();
}
