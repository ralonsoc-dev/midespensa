import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormField, form, maxLength, required, submit, validate } from '@angular/forms/signals';
import { LucideTriangleAlert } from '@lucide/angular';
import { isDate } from '@shared/domain/dates';
import { matches } from '@shared/domain/search';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { NumberField } from '@shared/ui/number-field';
import { SelectField } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { MEAL_TYPES, MealDetails, MealType } from '../domain/meal';

export interface RecipeOption {
  id: string;
  title: string;
  /** Avisos de alergias de las personas del hogar. */
  warnings: string[];
}

const MAX_SUGGESTIONS = 6;

/** Sirve para planificar, cambiar y mover una comida: la fecha y la franja son dos campos más. */
@Component({
  selector: 'app-meal-form',
  imports: [Alert, Button, FormField, LucideTriangleAlert, NumberField, SelectField, TextField],
  template: `
    <form class="flex flex-col gap-4" novalidate (submit)="send($event)">
      <div class="flex flex-col gap-2">
        <app-text-field
          [formField]="form.title"
          label="Qué vais a comer"
          i18n-label
          hint="Elige una receta o escribe otra cosa, como «Comemos fuera»."
          i18n-hint
        />
        @if (recipe(); as chosen) {
          <p class="text-sm text-text-muted" role="status" i18n>Es una receta de tu recetario.</p>
          @for (warning of chosen.warnings; track warning) {
            <p class="flex items-start gap-2 text-danger" role="status">
              <svg lucideTriangleAlert class="mt-0.5 size-5 shrink-0"></svg>
              {{ warning }}
            </p>
          }
        } @else if (suggestions().length) {
          <ul class="flex flex-wrap gap-2" aria-label="Recetas" i18n-aria-label>
            @for (option of suggestions(); track option.id) {
              <li>
                <button
                  type="button"
                  class="min-h-11 cursor-pointer rounded-xl border border-primary bg-primary-soft px-3 text-left"
                  (click)="choose(option)"
                >
                  {{ option.title }}
                </button>
              </li>
            }
          </ul>
        }
      </div>
      <app-number-field [formField]="form.servings" label="Comensales" i18n-label />
      <div class="grid items-start gap-4 sm:grid-cols-2">
        <app-text-field [formField]="form.date" type="date" label="Día" i18n-label />
        <app-select-field [formField]="form.type" label="Franja" i18n-label [options]="types" />
      </div>
      <app-alert [message]="error()" />
      <div class="flex flex-wrap justify-end gap-3">
        <button appButton variant="secondary" type="button" (click)="closed.emit()" i18n>
          Cerrar
        </button>
        <button appButton type="submit" [disabled]="busy()" i18n>Guardar</button>
      </div>
    </form>
  `,
})
export class MealForm {
  readonly initial = input.required<MealDetails>();
  readonly recipes = input.required<readonly RecipeOption[]>();
  readonly busy = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<MealDetails>();
  readonly closed = output();

  protected readonly types = [...MEAL_TYPES];
  protected readonly model = linkedSignal(() => {
    const { title, servings, date, type } = this.initial();
    return { title, date, type: type as string, servings: servings as number | null };
  });
  protected readonly form = form(this.model, (path) => {
    required(path.title, { message: $localize`Escribe qué vais a comer.` });
    maxLength(path.title, 120, { message: $localize`Usa 120 caracteres como máximo.` });
    validate(path.servings, ({ value }) => {
      const servings = value();
      return servings !== null && Number.isInteger(servings) && servings >= 1 && servings <= 100
        ? undefined
        : { kind: 'servings', message: $localize`Escribe un número entero entre 1 y 100.` };
    });
    validate(path.date, ({ value }) =>
      isDate(value()) ? undefined : { kind: 'date', message: $localize`Elige un día.` },
    );
  });

  /** La elegida, que puede estar archivada o tener el mismo título que otra. */
  private readonly chosen = linkedSignal<Pick<RecipeOption, 'id' | 'title'> | null>(() => {
    const { recipeId, title } = this.initial();
    return recipeId ? { id: recipeId, title } : null;
  });
  /** Escribir el título exacto de una receta equivale a elegirla. */
  protected readonly recipe = computed(() => {
    const title = this.model().title.trim().toLowerCase();
    const chosen = this.chosen();
    if (chosen && chosen.title.trim().toLowerCase() === title) {
      const known = this.recipes().find((r) => r.id === chosen.id);
      return { id: chosen.id, warnings: known?.warnings ?? [] };
    }
    return this.recipes().find((r) => r.title.trim().toLowerCase() === title) ?? null;
  });
  protected readonly suggestions = computed(() =>
    this.recipes()
      .filter((r) => matches(r.title, this.model().title))
      .slice(0, MAX_SUGGESTIONS),
  );

  protected choose(option: RecipeOption): void {
    this.chosen.set(option);
    this.model.update((model) => ({ ...model, title: option.title }));
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const { title, servings, date, type } = this.model();
      this.submitted.emit({
        title,
        date,
        type: type as MealType,
        servings: servings ?? 1,
        recipeId: this.recipe()?.id ?? null,
      });
    });
  }
}
