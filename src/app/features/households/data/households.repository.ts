import { Injectable, inject } from '@angular/core';
import { unwrap } from '@core/errors/app-error';
import { HouseholdRole } from '@core/household/data/household-context.repository';
import { SUPABASE } from '@core/supabase/supabase.client';
import { Preference, PreferenceKind } from '../domain/preferences';

export interface Member {
  userId: string;
  name: string;
  role: HouseholdRole;
}

export interface Invitation {
  id: string;
  email: string | null;
  expiresAt: string;
}

@Injectable({ providedIn: 'root' })
export class HouseholdsRepository {
  private readonly supabase = inject(SUPABASE);

  async create(name: string): Promise<string> {
    return unwrap(await this.supabase.rpc('create_household', { p_name: name }));
  }

  async update(id: string, name: string, expiryWarningDays: number): Promise<void> {
    unwrap(
      await this.supabase
        .from('households')
        .update({ name, expiry_warning_days: expiryWarningDays })
        .eq('id', id),
    );
  }

  async delete(id: string): Promise<void> {
    await this.deletePhotos(id);
    unwrap(await this.supabase.from('households').delete().eq('id', id));
  }

  /** El almacén de fotos no se borra en cascada, y sin hogar ya no habría permiso. */
  private async deletePhotos(householdId: string): Promise<void> {
    const photos = this.supabase.storage.from('recipe-photos');
    const recipes = unwrap(await photos.list(householdId, { limit: 1000 }));
    for (const recipe of recipes) {
      const folder = `${householdId}/${recipe.name}`;
      const files = unwrap(await photos.list(folder));
      if (files.length) {
        unwrap(await photos.remove(files.map((file) => `${folder}/${file.name}`)));
      }
    }
  }

  async leave(id: string): Promise<void> {
    unwrap(await this.supabase.rpc('leave_household', { p_household_id: id }));
  }

  async members(householdId: string): Promise<Member[]> {
    const rows = unwrap(
      await this.supabase
        .from('household_members')
        .select('user_id, role, profiles(display_name)')
        .eq('household_id', householdId)
        .order('created_at'),
    );
    return rows.map((row) => ({
      userId: row.user_id,
      name: row.profiles.display_name,
      role: row.role as HouseholdRole,
    }));
  }

  async changeRole(householdId: string, userId: string, role: HouseholdRole): Promise<void> {
    unwrap(
      await this.supabase.rpc('change_member_role', {
        p_household_id: householdId,
        p_user_id: userId,
        p_role: role,
      }),
    );
  }

  async removeMember(householdId: string, userId: string): Promise<void> {
    unwrap(
      await this.supabase.rpc('remove_member', { p_household_id: householdId, p_user_id: userId }),
    );
  }

  /** Solo las que todavía se pueden usar. */
  async invitations(householdId: string): Promise<Invitation[]> {
    const rows = unwrap(
      await this.supabase
        .from('household_invitations')
        .select('id, email, expires_at')
        .eq('household_id', householdId)
        .is('accepted_at', null)
        .is('revoked_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false }),
    );
    return rows.map((row) => ({ id: row.id, email: row.email, expiresAt: row.expires_at }));
  }

  /** El token solo se devuelve aquí; después no se puede recuperar. */
  async invite(householdId: string, email: string): Promise<string> {
    const [row] = unwrap(
      await this.supabase.rpc('create_invitation', {
        p_household_id: householdId,
        ...(email ? { p_email: email } : {}),
      }),
    );
    if (!row) throw new Error('create_invitation no ha devuelto datos');
    return row.token;
  }

  async revokeInvitation(id: string): Promise<void> {
    unwrap(await this.supabase.rpc('revoke_invitation', { p_invitation_id: id }));
  }

  async previewInvitation(token: string): Promise<{ household: string; alreadyMember: boolean }> {
    const [row] = unwrap(await this.supabase.rpc('preview_invitation', { p_token: token }));
    if (!row) throw new Error('preview_invitation no ha devuelto datos');
    return { household: row.household_name, alreadyMember: row.already_member };
  }

  async acceptInvitation(token: string): Promise<void> {
    unwrap(await this.supabase.rpc('accept_invitation', { p_token: token }));
  }

  async preferences(householdId: string): Promise<Preference[]> {
    const rows = unwrap(
      await this.supabase
        .from('user_food_preferences')
        .select('id, user_id, kind, allergen_code, value')
        .eq('household_id', householdId)
        .order('created_at'),
    );
    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      kind: row.kind as PreferenceKind,
      allergenCode: row.allergen_code,
      value: row.value,
    }));
  }

  async addPreference(
    householdId: string,
    kind: PreferenceKind,
    content: { allergenCode: string } | { value: string },
  ): Promise<void> {
    unwrap(
      await this.supabase.from('user_food_preferences').insert({
        household_id: householdId,
        kind,
        ...('value' in content
          ? { value: content.value }
          : { allergen_code: content.allergenCode }),
      }),
    );
  }

  async removePreference(id: string): Promise<void> {
    unwrap(await this.supabase.from('user_food_preferences').delete().eq('id', id));
  }

  async updateDisplayName(userId: string, name: string): Promise<void> {
    unwrap(await this.supabase.from('profiles').update({ display_name: name }).eq('id', userId));
  }
}
