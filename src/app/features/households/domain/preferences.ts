export type PreferenceKind = 'allergy' | 'intolerance' | 'diet' | 'dislike';

export interface Preference {
  id: string;
  userId: string;
  kind: PreferenceKind;
  allergenCode: string | null;
  value: string | null;
}

/** Los 14 alérgenos de declaración obligatoria en la UE. Los códigos coinciden con la base de datos. */
export const ALLERGENS: readonly { code: string; label: string }[] = [
  { code: 'gluten', label: $localize`Gluten` },
  { code: 'crustaceans', label: $localize`Crustáceos` },
  { code: 'eggs', label: $localize`Huevos` },
  { code: 'fish', label: $localize`Pescado` },
  { code: 'peanuts', label: $localize`Cacahuetes` },
  { code: 'soybeans', label: $localize`Soja` },
  { code: 'milk', label: $localize`Leche` },
  { code: 'nuts', label: $localize`Frutos de cáscara` },
  { code: 'celery', label: $localize`Apio` },
  { code: 'mustard', label: $localize`Mostaza` },
  { code: 'sesame', label: $localize`Sésamo` },
  { code: 'sulphites', label: $localize`Sulfitos` },
  { code: 'lupin', label: $localize`Altramuces` },
  { code: 'molluscs', label: $localize`Moluscos` },
];

export function preferenceLabel(preference: Pick<Preference, 'allergenCode' | 'value'>): string {
  const allergen = ALLERGENS.find((a) => a.code === preference.allergenCode);
  return allergen?.label ?? preference.value ?? '';
}
