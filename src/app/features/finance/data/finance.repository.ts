import { Injectable, inject } from '@angular/core';
import { unwrap } from '@core/errors/app-error';
import { SUPABASE } from '@core/supabase/supabase.client';
import { Budget, CategoryTotal, DayTotal, Period } from '../domain/spending';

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
