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
