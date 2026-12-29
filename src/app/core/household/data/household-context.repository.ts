import { Injectable, inject } from '@angular/core';
import { unwrap } from '@core/errors/app-error';
import { SUPABASE } from '@core/supabase/supabase.client';

export type HouseholdRole = 'owner' | 'member';

export interface HouseholdSummary {
  id: string;
  name: string;
  timezone: string;
  expiryWarningDays: number;
  role: HouseholdRole;
}

export interface HouseholdContextData {
  displayName: string;
  lastHouseholdId: string | null;
  households: HouseholdSummary[];
}

@Injectable({ providedIn: 'root' })
export class HouseholdContextRepository {
  private readonly supabase = inject(SUPABASE);

  async load(userId: string): Promise<HouseholdContextData> {
    const [profile, memberships] = await Promise.all([
      this.supabase
        .from('profiles')
        .select('display_name, last_household_id')
        .eq('id', userId)
        .single(),
      this.supabase
        .from('household_members')
        .select('role, households(id, name, timezone, expiry_warning_days)')
        .eq('user_id', userId)
        .order('created_at'),
    ]);
    const { display_name, last_household_id } = unwrap(profile);
    return {
      displayName: display_name,
      lastHouseholdId: last_household_id,
      households: unwrap(memberships).map(({ role, households: h }) => ({
        id: h.id,
        name: h.name,
        timezone: h.timezone,
        expiryWarningDays: h.expiry_warning_days,
        role: role as HouseholdRole,
      })),
    };
  }

  async setLast(userId: string, householdId: string): Promise<void> {
    unwrap(
      await this.supabase
        .from('profiles')
        .update({ last_household_id: householdId })
        .eq('id', userId),
    );
  }
}
