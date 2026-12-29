import { Injectable, inject } from '@angular/core';
import { AppError, unwrap } from '@core/errors/app-error';
import { TablesUpdate } from '@core/supabase/database.types';
import { SUPABASE } from '@core/supabase/supabase.client';
import { UnitCode } from '@shared/domain/units';
import {
  ActualDetails,
  GenerateOptions,
  ItemDetails,
  ListSummary,
  Origin,
  ShoppingItem,
  ShoppingList,
} from '../domain/shopping-list';

const LIST = 'id, name, status, period_from, period_to, include_optional, include_min_stock';

interface ListRow {
  id: string;
  name: string;
  status: string;
  period_from: string | null;
  period_to: string | null;
  include_optional: boolean;
  include_min_stock: boolean;
}

@Injectable({ providedIn: 'root' })
export class ShoppingRepository {
  private readonly supabase = inject(SUPABASE);

  async lists(householdId: string): Promise<ListSummary[]> {
    const rows = unwrap(
      await this.supabase
        .from('shopping_lists')
        .select(`${LIST}, shopping_list_items(is_checked, purchased_at)`)
        .eq('household_id', householdId)
        .order('created_at', { ascending: false }),
    );
    return rows.map((row) => {
      const items = row.shopping_list_items.filter((item) => !item.purchased_at);
      return {
        ...toList(row),
        total: items.length,
        checked: items.filter((item) => item.is_checked).length,
      };
    });
  }

  /** null si no existe o es de otro hogar. */
  async list(
    householdId: string,
    id: string,
  ): Promise<{ list: ShoppingList; items: ShoppingItem[] } | null> {
    const [list, items] = await Promise.all([
      this.supabase
        .from('shopping_lists')
        .select(LIST)
        .eq('household_id', householdId)
        .eq('id', id)
        .maybeSingle(),
      this.supabase
        .from('shopping_list_items')
        .select(
          'id, product_id, description, source, needed_quantity, unit_code, needed_for, is_checked, actual_quantity, actual_unit_code, actual_price, expires_on, purchased_at',
        )
        .eq('household_id', householdId)
        .eq('shopping_list_id', id)
        .order('created_at')
        .order('id'),
    ]);
    const row = unwrap<ListRow | null>(list) as ListRow | null;
    const rows = unwrap(items);
    return (
      row && {
        list: toList(row),
        items: rows.map((item) => ({
          id: item.id,
          productId: item.product_id,
          description: item.description,
          quantity: item.needed_quantity,
          unit: item.unit_code as UnitCode | null,
          auto: item.source === 'auto',
          origins: item.needed_for as unknown as Origin[],
          checked: item.is_checked,
          purchased: item.purchased_at !== null,
          actualQuantity: item.actual_quantity,
          actualUnit: item.actual_unit_code as UnitCode | null,
          price: item.actual_price,
          expiresOn: item.expires_on,
        })),
      }
    );
  }

  /** El identificador lo pone quien llama, para poder reintentar sin crear otra igual. */
  create(householdId: string, id: string, name: string): Promise<void> {
    return once(async () =>
      unwrap(
        await this.supabase
          .from('shopping_lists')
          .insert({ id, household_id: householdId, name: name.trim() }),
      ),
    );
  }

  async rename(id: string, name: string): Promise<void> {
    unwrap(await this.supabase.from('shopping_lists').update({ name: name.trim() }).eq('id', id));
  }

  async archive(id: string, archived: boolean): Promise<void> {
    unwrap(
      await this.supabase
        .from('shopping_lists')
        .update({ status: archived ? 'archived' : 'active' })
        .eq('id', id),
    );
  }

  async delete(id: string): Promise<void> {
    unwrap(await this.supabase.from('shopping_lists').delete().eq('id', id));
  }

  /** RF-602: crea la lista si no existe y recalcula lo que sale del menú. */
  async generate(
    householdId: string,
    id: string,
    name: string,
    { from, to, includeOptional, includeMinStock }: GenerateOptions,
  ): Promise<void> {
    unwrap(
      await this.supabase.rpc('generate_shopping_list', {
        p_household_id: householdId,
        p_list_id: id,
        p_name: name.trim(),
        p_from: from,
        p_to: to,
        p_include_optional: includeOptional,
        p_include_min_stock: includeMinStock,
      }),
    );
  }

  addItem(householdId: string, listId: string, id: string, details: ItemDetails): Promise<void> {
    return once(async () =>
      unwrap(
        await this.supabase.from('shopping_list_items').insert({
          id,
          household_id: householdId,
          shopping_list_id: listId,
          product_id: details.productId,
          ...toColumns(details),
        }),
      ),
    );
  }

  /** Lo que sale del menú conserva lo que hacía falta: solo se anota lo comprado. */
  updateItem(
    { id, auto }: Pick<ShoppingItem, 'id' | 'auto'>,
    details: ItemDetails & ActualDetails,
  ): Promise<void> {
    return this.changeItem(id, {
      ...(auto ? {} : toColumns(details)),
      actual_quantity: details.actualQuantity,
      actual_unit_code: details.actualQuantity === null ? null : details.actualUnit,
      actual_price: details.price,
      expires_on: details.expiresOn,
    });
  }

  /** RN-20: solo marca la línea; el stock entra al confirmar la compra. */
  checkItem(id: string, checked: boolean): Promise<void> {
    return this.changeItem(id, { is_checked: checked });
  }

  async removeItem(id: string): Promise<void> {
    unwrap(await this.supabase.from('shopping_list_items').delete().eq('id', id));
  }

  private async changeItem(
    id: string,
    changes: TablesUpdate<'shopping_list_items'>,
  ): Promise<void> {
    const rows = unwrap(
      await this.supabase.from('shopping_list_items').update(changes).eq('id', id).select('id'),
    );
    // Otra persona la ha quitado o ha vuelto a generar la lista.
    if (!rows.length) throw new AppError('item_gone');
  }
}

/** Repetir un alta que ya se guardó no es un error. */
async function once(insert: () => Promise<unknown>): Promise<void> {
  try {
    await insert();
  } catch (error) {
    if (!(error instanceof AppError && error.code === 'duplicate')) throw error;
  }
}

function toColumns({ description, quantity, unit }: ItemDetails) {
  return {
    description: description?.trim() ?? null,
    needed_quantity: quantity,
    unit_code: quantity === null ? null : unit,
  };
}

function toList(row: ListRow): ShoppingList {
  return {
    id: row.id,
    name: row.name,
    archived: row.status === 'archived',
    generated:
      row.period_from && row.period_to
        ? {
            from: row.period_from,
            to: row.period_to,
            includeOptional: row.include_optional,
            includeMinStock: row.include_min_stock,
          }
        : null,
  };
}
