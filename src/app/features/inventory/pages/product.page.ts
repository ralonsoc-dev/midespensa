import { Component, computed, inject, linkedSignal, resource } from '@angular/core';
import {
  FormField,
  form,
  max,
  maxLength,
  min,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { ALLERGENS } from '@shared/domain/allergens';
import { UNITS, UnitCode } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { NumberField } from '@shared/ui/number-field';
import { PageHeader } from '@shared/ui/page-header';
import { SelectField, SelectOption } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { CatalogRepository } from '../data/catalog.repository';
import { Place, fromForm, toForm } from '../domain/product';

@Component({
  selector: 'app-product-page',
  imports: [
    Alert,
    Button,
    Card,
    ErrorState,
    FormField,
    LoadingState,
    NumberField,
    PageHeader,
    RouterLink,
    SelectField,
    TextField,
  ],
  templateUrl: './product.page.html',
})
export class ProductPage {
  private readonly repository = inject(CatalogRepository);
  private readonly context = inject(HouseholdContext);
  private readonly router = inject(Router);
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  protected readonly action = new Action();
  protected readonly allergens = ALLERGENS;
  protected readonly units: SelectOption[] = [
    { value: 'g', label: $localize`Gramos (g)` },
    { value: 'kg', label: $localize`Kilogramos (kg)` },
    { value: 'ml', label: $localize`Mililitros (ml)` },
    { value: 'l', label: $localize`Litros (l)` },
    { value: 'unit', label: $localize`Unidades` },
  ];

  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: householdId }) => {
      const [product, categories, locations] = await Promise.all([
        this.id ? this.repository.product(householdId, this.id) : null,
        this.repository.places(householdId, 'categories'),
        this.repository.places(householdId, 'locations'),
      ]);
      return { product, categories, locations };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly product = computed(() =>
    this.data.hasValue() ? this.data.value().product : null,
  );
  protected readonly categories = computed(() =>
    this.data.hasValue()
      ? options(this.data.value().categories, this.product()?.categoryId, $localize`Sin categoría`)
      : [],
  );
  protected readonly locations = computed(() =>
    this.data.hasValue()
      ? options(this.data.value().locations, this.product()?.locationId, $localize`Sin ubicación`)
      : [],
  );

  protected readonly model = linkedSignal(() => toForm(this.product()));
  protected readonly form = form(this.model, (path) => {
    required(path.name, { message: $localize`Escribe un nombre.` });
    maxLength(path.name, 80, { message: $localize`Usa 80 caracteres como máximo.` });
    min(path.minStock, 0, { message: $localize`No puede ser negativo.` });
    for (const field of [path.unitWeight, path.density]) {
      validate(field, ({ value }) => {
        const number = value();
        return number !== null && number <= 0
          ? { kind: 'positive', message: $localize`Tiene que ser mayor que cero.` }
          : undefined;
      });
    }
    min(path.shelfLifeDays, 0, { message: $localize`No puede ser negativo.` });
    max(path.shelfLifeDays, 3650, { message: $localize`Usa 3650 días como máximo.` });
    validate(path.shelfLifeDays, ({ value }) =>
      Number.isInteger(value() ?? 0)
        ? undefined
        : { kind: 'integer', message: $localize`Escribe un número entero de días.` },
    );
  });
  protected readonly back = this.id ? `/despensa/productos/${this.id}` : '/despensa';
  protected readonly heading = this.id ? $localize`Editar producto` : $localize`Nuevo producto`;
  protected readonly minStockLabel = computed(() => {
    const { symbol } = UNITS[this.form.displayUnit().value() as UnitCode];
    return $localize`Mínimo (${symbol}:unidad:)`;
  });

  protected toggleAllergen(code: string, checked: boolean): void {
    this.form
      .allergens()
      .value.update((codes) => (checked ? [...codes, code] : codes.filter((c) => c !== code)));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const householdId = this.context.active()?.id;
      if (!householdId) return;
      const details = fromForm(this.form().value());
      const saved = await this.action.run(() =>
        this.id
          ? this.repository.updateProduct(this.id, details)
          : this.repository.createProduct(householdId, details),
      );
      if (saved) await this.router.navigateByUrl(this.back);
    });
  }

  protected async archive(archived: boolean): Promise<void> {
    const id = this.id;
    if (id && (await this.action.run(() => this.repository.archiveProduct(id, archived)))) {
      await this.router.navigateByUrl('/despensa');
    }
  }
}

/** Oculta lo archivado, salvo que el producto ya lo use. */
function options(
  places: readonly Place[],
  current: string | null | undefined,
  none: string,
): SelectOption[] {
  return [
    { value: '', label: none },
    ...places
      .filter((p) => !p.archived || p.id === current)
      .map((p) => ({ value: p.id, label: p.name })),
  ];
}
