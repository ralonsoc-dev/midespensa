import { ALLERGENS } from '@shared/domain/allergens';

export type PreferenceKind = 'allergy' | 'intolerance' | 'diet' | 'dislike';

export interface Preference {
  id: string;
  userId: string;
  kind: PreferenceKind;
  allergenCode: string | null;
  value: string | null;
}

export function preferenceLabel(preference: Pick<Preference, 'allergenCode' | 'value'>): string {
  const allergen = ALLERGENS.find((a) => a.code === preference.allergenCode);
  return allergen?.label ?? preference.value ?? '';
}
