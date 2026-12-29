import { Component, input, linkedSignal, output, signal } from '@angular/core';
import { FormField, form, maxLength, required, submit, validate } from '@angular/forms/signals';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { NumberField } from '@shared/ui/number-field';
import { SelectField, SelectOption } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';

export interface QuickProduct {
  name: string;
  displayUnit: string;
  categoryId: string;
}

/** Alta rápida de un producto sin salir de la receta. */
@Component({
  selector: 'app-quick-product-form',
  imports: [Alert, Button, FormField, SelectField, TextField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      <app-text-field [formField]="form.name" label="Nombre" i18n-label />
      <app-select-field
        [formField]="form.displayUnit"
        label="Se mide en"
        i18n-label
        [options]="units"
      />
      <app-select-field
        [formField]="form.categoryId"
        label="Categoría"
        i18n-label
        [options]="categories()"
      />
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        <button appButton variant="secondary" type="button" (click)="cancelled.emit()" i18n>
          Cancelar
        </button>
        <button appButton type="submit" [disabled]="busy()" i18n>Crear producto</button>
      </div>
    </form>
  `,
})
export class QuickProductForm {
  readonly name = input.required<string>();
  readonly categories = input.required<readonly SelectOption[]>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<QuickProduct>();
  readonly cancelled = output();

  protected readonly units: SelectOption[] = [
    { value: 'g', label: $localize`Gramos (g)` },
    { value: 'kg', label: $localize`Kilogramos (kg)` },
    { value: 'ml', label: $localize`Mililitros (ml)` },
    { value: 'l', label: $localize`Litros (l)` },
    { value: 'unit', label: $localize`Unidades` },
  ];
  protected readonly model = linkedSignal<QuickProduct>(() => ({
    name: this.name(),
    displayUnit: 'g',
    categoryId: '',
  }));
  protected readonly form = form(this.model, (path) => {
    required(path.name, { message: $localize`Escribe un nombre.` });
    maxLength(path.name, 80, { message: $localize`Usa 80 caracteres como máximo.` });
  });

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => this.submitted.emit(this.form().value()));
  }
}

export interface EquivalenceValue {
  unitWeight: number | null;
  density: number | null;
}

/** RN-10: pide lo que falta para poder usar una unidad con un producto. */
@Component({
  selector: 'app-equivalence-form',
  imports: [Alert, Button, FormField, NumberField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      <p class="text-text-muted" i18n>
        Con este dato, la app sabrá cuánto se gasta de {{ product() }}. Vale una estimación.
      </p>
      @if (needs('unitWeight')) {
        <app-number-field [formField]="form.unitWeight" label="Peso de una unidad (g)" i18n-label />
      }
      @if (needs('density')) {
        <app-number-field
          [formField]="form.density"
          label="Peso de un mililitro (g)"
          i18n-label
          hint="El agua pesa 1; la harina, unos 0,55."
          i18n-hint
        />
      }
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        <button appButton variant="secondary" type="button" (click)="cancelled.emit()" i18n>
          Cancelar
        </button>
        <button appButton type="submit" [disabled]="busy()" i18n>Guardar equivalencia</button>
      </div>
    </form>
  `,
})
export class EquivalenceForm {
  readonly product = input.required<string>();
  readonly missing = input.required<readonly (keyof EquivalenceValue)[]>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<EquivalenceValue>();
  readonly cancelled = output();

  protected readonly model = signal<EquivalenceValue>({ unitWeight: null, density: null });
  protected readonly form = form(this.model, (path) => {
    for (const key of ['unitWeight', 'density'] as const) {
      validate(path[key], ({ value }) =>
        this.needs(key) && !((value() ?? 0) >= 0.001)
          ? { kind: 'positive', message: $localize`Tiene que ser mayor que cero.` }
          : undefined,
      );
    }
  });

  protected needs(key: keyof EquivalenceValue): boolean {
    return this.missing().includes(key);
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => this.submitted.emit(this.form().value()));
  }
}
