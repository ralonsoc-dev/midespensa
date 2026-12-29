import { SchemaPath, maxLength, validate } from '@angular/forms/signals';
import { isDate } from '@shared/domain/dates';

/** Supermercado, fecha y total, iguales al guardar una compra y al corregirla. */
export function purchaseRules(
  path: { store: SchemaPath<string>; date: SchemaPath<string>; total: SchemaPath<number | null> },
  today: () => string,
): void {
  maxLength(path.store, 80, { message: $localize`Usa como mucho 80 caracteres.` });
  validate(path.date, ({ value }) =>
    isDate(value()) && value() <= today()
      ? undefined
      : { kind: 'date', message: $localize`Elige hoy o un día anterior.` },
  );
  validate(path.total, ({ value }) => {
    const total = value();
    return total === null
      ? { kind: 'required', message: $localize`Escribe el total del tique.` }
      : priceError(total);
  });
}

export function priceError(price: number | null) {
  return price === null || (price >= 0 && price <= 1_000_000)
    ? undefined
    : { kind: 'range', message: $localize`Revisa el importe.` };
}
