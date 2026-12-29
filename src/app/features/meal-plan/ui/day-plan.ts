import { Component, computed, input, output, signal } from '@angular/core';
import { LucideCheck, LucidePlus, LucideTriangleAlert } from '@lucide/angular';
import { formatDay } from '@shared/domain/dates';
import { MEAL_TYPES, Meal, MealType, Slot } from '../domain/meal';
import { COVERAGE_LABELS, Coverage, isUnconfirmed } from '../domain/preparation';

/** Las cuatro franjas de un día. Las comidas se abren al pulsarlas o se arrastran a otra franja. */
@Component({
  selector: 'app-day-plan',
  imports: [LucideCheck, LucidePlus, LucideTriangleAlert],
  template: `
    @for (slot of slots(); track slot.type) {
      <div
        class="rounded-xl border p-2"
        [class]="
          over() === slot.type ? 'border-primary bg-primary-soft' : 'border-border bg-surface'
        "
        [attr.data-slot]="date() + ' ' + slot.type"
        (dragover)="dragOver($event, slot.type)"
        (dragleave)="over.set(null)"
        (drop)="drop($event, slot.type)"
      >
        <div class="flex items-center justify-between gap-1">
          <span class="pl-1 text-sm text-text-muted">{{ slot.label }}</span>
          <button
            type="button"
            class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-primary hover:bg-surface-muted"
            [attr.aria-label]="addLabel(slot.label)"
            (click)="added.emit({ date: date(), type: slot.type })"
          >
            <svg lucidePlus class="size-5"></svg>
          </button>
        </div>
        @if (slot.meals.length) {
          <ul class="mt-1 flex flex-col gap-1.5" [attr.aria-label]="slot.label">
            @for (meal of slot.meals; track meal.id) {
              <li>
                <button
                  type="button"
                  class="min-h-11 w-full cursor-pointer rounded-lg border border-border bg-bg px-2.5 py-1.5 text-left hover:border-primary"
                  [draggable]="meal.status !== 'prepared'"
                  (dragstart)="$event.dataTransfer?.setData('text/plain', meal.id)"
                  (click)="opened.emit(meal)"
                >
                  <span
                    class="block font-medium break-words"
                    [class.line-through]="meal.status === 'cancelled'"
                    >{{ meal.title }}</span
                  >
                  <span class="flex items-center gap-1 text-sm text-text-muted">
                    @switch (meal.status) {
                      @case ('prepared') {
                        <svg lucideCheck class="size-4"></svg>
                        <ng-container i18n>Preparada</ng-container>
                      }
                      @case ('cancelled') {
                        <ng-container i18n>Cancelada</ng-container>
                      }
                      @default {
                        <ng-container i18n>{meal.servings, plural,
                          =1 {1 comensal}
                          other {{{ meal.servings }} comensales}
                        }</ng-container>
                      }
                    }
                  </span>
                  @if (state(meal); as state) {
                    <span
                      class="flex items-center gap-1 text-sm"
                      [class]="state.warn ? 'text-danger' : 'text-primary'"
                    >
                      @if (state.warn) {
                        <svg lucideTriangleAlert class="size-4 shrink-0"></svg>
                      } @else {
                        <svg lucideCheck class="size-4 shrink-0"></svg>
                      }
                      {{ state.label }}
                    </span>
                  }
                </button>
              </li>
            }
          </ul>
        }
      </div>
    }
  `,
  host: { class: 'flex flex-col gap-2' },
})
export class DayPlan {
  readonly date = input.required<string>();
  readonly meals = input.required<readonly Meal[]>();
  readonly today = input.required<string>();
  readonly coverage = input.required<ReadonlyMap<string, Coverage>>();
  readonly added = output<Slot>();
  readonly opened = output<Meal>();
  readonly dropped = output<{ id: string; slot: Slot }>();

  protected readonly over = signal<MealType | null>(null);
  protected readonly slots = computed(() =>
    MEAL_TYPES.map(({ value, label }) => ({
      type: value,
      label,
      meals: this.meals().filter((meal) => meal.type === value),
    })),
  );

  /** Solo lo planificado: qué tiene o le falta, o si se quedó sin confirmar. */
  protected state(meal: Meal): { label: string; warn: boolean } | null {
    if (meal.status !== 'planned') return null;
    if (isUnconfirmed(meal, this.today())) return { label: $localize`Sin confirmar`, warn: true };
    const coverage = this.coverage().get(meal.id);
    return coverage ? { label: COVERAGE_LABELS[coverage], warn: coverage !== 'covered' } : null;
  }

  protected addLabel(slot: string): string {
    return $localize`Añadir a ${slot}, ${formatDay(this.date())}`;
  }

  protected dragOver(event: DragEvent, type: MealType): void {
    event.preventDefault();
    this.over.set(type);
  }

  protected drop(event: DragEvent, type: MealType): void {
    event.preventDefault();
    this.over.set(null);
    const id = event.dataTransfer?.getData('text/plain');
    if (id) this.dropped.emit({ id, slot: { date: this.date(), type } });
  }
}
