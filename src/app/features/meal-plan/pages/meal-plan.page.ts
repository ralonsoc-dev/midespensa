import {
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { liveResource } from '@core/household/live-resource';
import { HouseholdsRepository } from '@features/households';
import { CatalogRepository, Product, StockRepository } from '@features/inventory';
import { RecipesRepository } from '@features/recipes';
import { ALLERGENS } from '@shared/domain/allergens';
import { formatDate, formatDay, formatMonth, isDate, todayIn } from '@shared/domain/dates';
import { formatQuantity } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Dialog } from '@shared/ui/dialog';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { MealPlanRepository } from '../data/meal-plan.repository';
import {
  Meal,
  MealDetails,
  PlanView,
  Slot,
  allergenWarnings,
  shift,
  visibleDays,
} from '../domain/meal';
import { Coverage, coverage, preparationItems } from '../domain/preparation';
import { CopyForm, CopyValue } from '../ui/copy-form';
import { DayPlan } from '../ui/day-plan';
import { MealForm, RecipeOption } from '../ui/meal-form';
import { PrepareForm, PrepareValue } from '../ui/prepare-form';

/** `id` y `key` se fijan al abrir para que reintentar no repita la operación. */
type OpenDialog =
  | { kind: 'meal'; id: string; key: string; initial: MealDetails; meal: Meal | null }
  | { kind: 'prepare'; key: string; meal: Meal }
  | { kind: 'copy'; id: string; from: string; week: boolean };

interface Options {
  recipes: RecipeOption[];
  products: readonly Product[];
  people: number;
}

const VIEWS: readonly { value: PlanView; label: string }[] = [
  { value: 'dia', label: $localize`Día` },
  { value: 'semana', label: $localize`Semana` },
  { value: 'mes', label: $localize`Mes` },
];

@Component({
  selector: 'app-meal-plan-page',
  imports: [
    Alert,
    Button,
    CopyForm,
    DayPlan,
    Dialog,
    ErrorState,
    LoadingState,
    LucideChevronLeft,
    LucideChevronRight,
    MealForm,
    PageHeader,
    PrepareForm,
    RouterLink,
  ],
  templateUrl: './meal-plan.page.html',
})
export class MealPlanPage {
  private readonly repository = inject(MealPlanRepository);
  private readonly recipes = inject(RecipesRepository);
  private readonly catalog = inject(CatalogRepository);
  private readonly stock = inject(StockRepository);
  private readonly households = inject(HouseholdsRepository);
  private readonly context = inject(HouseholdContext);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly dialogRef = viewChild.required(Dialog);

  protected readonly views = VIEWS;
  protected readonly action = new Action();
  protected readonly moving = new Action();
  protected readonly saved = signal<string | null>(null);
  protected readonly dialog = signal<OpenDialog | null>(null);
  protected readonly day = formatDay;

  /** RF-301: sin elegir vista, el día en móvil y la semana en escritorio. */
  private readonly defaultView: PlanView = matchMedia('(min-width: 768px)').matches
    ? 'semana'
    : 'dia';
  protected readonly view = computed(
    () => VIEWS.find((v) => v.value === this.params()?.get('vista'))?.value ?? this.defaultView,
  );
  protected readonly today = computed(() =>
    todayIn(this.context.active()?.timezone ?? 'Europe/Madrid'),
  );
  protected readonly date = computed(() => {
    const date = this.params()?.get('fecha') ?? null;
    return isDate(date) ? date : this.today();
  });
  protected readonly days = computed(() => visibleDays(this.view(), this.date()));
  protected readonly previous = computed(() => shift(this.view(), this.date(), -1));
  protected readonly next = computed(() => shift(this.view(), this.date(), 1));
  protected readonly period = computed(() => {
    const days = this.days();
    if (this.view() === 'dia') return formatDay(this.date());
    if (this.view() === 'mes') return formatMonth(this.date());
    return `${formatDate(days[0] ?? '')} – ${formatDate(days.at(-1) ?? '')}`;
  });

  private readonly live = liveResource({
    tables: ['meal_plan_entries', 'inventory_lots'],
    params: () => {
      const householdId = this.context.active()?.id;
      const days = this.days();
      const [from, to] = [days[0], days.at(-1)];
      return householdId && from && to ? { householdId, from, to, today: this.today() } : undefined;
    },
    loader: async ({ householdId, from, to, today }) => {
      const [meals, needs, unconfirmed] = await Promise.all([
        this.repository.list(householdId, from, to),
        this.repository.needs(householdId, from, to),
        this.repository.unconfirmed(householdId, today),
      ]);
      return { meals, needs, unconfirmed };
    },
  });
  protected readonly data = this.live.data;
  /** Recetas con sus avisos de alergias (RF-106) y cuántas personas hay en el hogar. */
  protected readonly options = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: householdId }): Promise<Options> => {
      const [recipes, products, preferences, members] = await Promise.all([
        this.recipes.list(householdId),
        this.catalog.products(householdId),
        this.households.preferences(householdId),
        this.households.members(householdId),
      ]);
      const allergens = new Map(products.map((p) => [p.id, p.allergens]));
      const names = new Map(members.map((m) => [m.userId, m.name]));
      const options = recipes
        .filter((recipe) => !recipe.archived)
        .map(({ id, title, ingredients }) => ({
          id,
          title,
          warnings: allergenWarnings(
            new Set(ingredients.flatMap((i) => allergens.get(i.productId) ?? [])),
            preferences,
          ).map(({ userId, codes }) => warning(names.get(userId) ?? '', codes)),
        }));
      return { recipes: options, products, people: members.length };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error() ?? this.options.error();
    return error ? errorMessage(error) : null;
  });
  private readonly byDay = computed(() => {
    const meals = new Map<string, Meal[]>(this.days().map((day) => [day, []]));
    for (const meal of this.data.hasValue() ? this.data.value().meals : []) {
      meals.get(meal.date)?.push(meal);
    }
    return meals;
  });
  protected readonly dialogHeading = computed(() => {
    const dialog = this.dialog();
    if (dialog?.kind === 'copy')
      return dialog.week ? $localize`Copiar semana` : $localize`Copiar día`;
    if (dialog?.kind === 'prepare') return $localize`Preparar ${dialog.meal.title}`;
    if (!dialog?.meal) return $localize`Añadir al menú`;
    return dialog.meal.status === 'prepared' ? dialog.meal.title : $localize`Cambiar comida`;
  });

  protected readonly unconfirmed = computed(() =>
    this.data.hasValue() ? this.data.value().unconfirmed : null,
  );
  private readonly needs = computed(() => {
    const needs = this.data.hasValue() ? this.data.value().needs : [];
    return (mealId: string) => needs.filter((need) => need.mealId === mealId);
  });
  /** RF-305 */
  protected readonly coverage = computed(() => {
    const result = new Map<string, Coverage>();
    for (const { id } of this.data.hasValue() ? this.data.value().meals : []) {
      const covered = coverage(this.needs()(id));
      if (covered) result.set(id, covered);
    }
    return result;
  });
  protected readonly shortages = computed(() => {
    const dialog = this.dialog();
    const products = this.options.hasValue() ? this.options.value().products : [];
    if (dialog?.kind !== 'meal') return [];
    return this.needs()(dialog.id)
      .filter((need) => need.missing > 0)
      .map(({ productId, missing }) => {
        const product = products.find((p) => p.id === productId);
        return product ? `${product.name} (${formatQuantity(missing, product.displayUnit)})` : '';
      });
  });

  /** Lo que se descontaría de la comida que se está preparando, con la despensa de ahora. */
  protected readonly preparation = resource({
    params: () => {
      const dialog = this.dialog();
      const householdId = this.context.active()?.id;
      return dialog?.kind === 'prepare' && householdId
        ? { householdId, meal: dialog.meal, today: this.today() }
        : undefined;
    },
    loader: async ({ params: { householdId, meal, today } }) => {
      const [recipe, products, lots] = await Promise.all([
        meal.recipeId ? this.recipes.get(householdId, meal.recipeId) : null,
        this.catalog.products(householdId),
        this.stock.lots(householdId),
      ]);
      // La base de datos aplica la misma fecha al descontar.
      const validOn = meal.date < today ? meal.date : today;
      return recipe
        ? preparationItems(
            recipe.ingredients,
            recipe.servings,
            meal.servings,
            products,
            lots,
            validOn,
          )
        : [];
    },
  });
  protected readonly prepareError = computed(() => {
    const error = this.preparation.error();
    return error ? errorMessage(error) : null;
  });

  protected meals(day: string): readonly Meal[] {
    return this.byDay().get(day) ?? [];
  }

  /** En el mes solo se cuentan las que siguen en pie. */
  protected active(day: string): readonly Meal[] {
    return this.meals(day).filter((meal) => meal.status !== 'cancelled');
  }

  protected retry(): void {
    if (this.data.error()) this.data.reload();
    if (this.options.error()) this.options.reload();
  }

  protected add(slot: Slot): void {
    const servings = this.options.value()?.people ?? 1;
    this.open({
      kind: 'meal',
      id: crypto.randomUUID(),
      key: crypto.randomUUID(),
      initial: { ...slot, title: '', recipeId: null, servings },
      meal: null,
    });
  }

  protected edit(meal: Meal): void {
    this.open({ kind: 'meal', id: meal.id, key: crypto.randomUUID(), initial: meal, meal });
  }

  protected askPrepare(meal: Meal): void {
    this.action.error.set(null);
    this.dialog.set({ kind: 'prepare', key: crypto.randomUUID(), meal });
    afterNextRender(() => this.dialogRef().focusHeading(), { injector: this.injector });
  }

  protected async prepare({ items, allowPartial }: PrepareValue): Promise<void> {
    await this.finish($localize`Preparada. Ya se ha descontado de tu despensa.`, async (dialog) => {
      if (dialog.kind !== 'prepare') return;
      await this.repository.prepare(dialog.key, dialog.meal.id, items, allowPartial);
    });
    // Si otra persona acaba de gastar algo, el formulario enseña lo que queda.
    if (this.action.error()) this.preparation.reload();
  }

  protected revert(): Promise<void> {
    return this.finish(
      $localize`Preparación deshecha. Lo descontado ha vuelto a tu despensa.`,
      async (dialog) => {
        if (dialog.kind === 'meal') await this.repository.revert(dialog.key, dialog.id);
      },
    );
  }

  protected askCopy(): void {
    this.open({
      kind: 'copy',
      id: crypto.randomUUID(),
      from: this.days()[0] ?? this.date(),
      week: this.view() === 'semana',
    });
  }

  protected close(): void {
    this.dialogRef().close();
  }

  protected save(value: MealDetails): Promise<void> {
    return this.finish($localize`Guardado.`, async (dialog, householdId) => {
      if (dialog.kind !== 'meal') return;
      if (dialog.meal) await this.repository.update(dialog.id, value);
      else await this.repository.create(householdId, dialog.id, value);
    });
  }

  protected cancelMeal(meal: Meal): Promise<void> {
    const cancelled = meal.status !== 'cancelled';
    return this.finish(
      cancelled ? $localize`Comida cancelada.` : $localize`Comida recuperada.`,
      () => this.repository.cancel(meal.id, cancelled),
    );
  }

  protected remove(meal: Meal): Promise<void> {
    return this.finish($localize`Comida quitada.`, () => this.repository.delete(meal.id));
  }

  protected async copy({ to, replace }: CopyValue): Promise<void> {
    await this.finish($localize`Copiado.`, async (dialog, householdId) => {
      if (dialog.kind !== 'copy') return;
      const { id, from, week } = dialog;
      await this.repository.copy(id, householdId, { from, to, days: week ? 7 : 1, replace });
      await this.router.navigate([], { queryParams: { vista: this.view(), fecha: to } });
    });
  }

  /** RF-303: soltar una comida en otra franja. */
  protected async drop({ id, slot }: { id: string; slot: Slot }): Promise<void> {
    const meal = this.data.value()?.meals.find((m) => m.id === id);
    if (!meal || (meal.date === slot.date && meal.type === slot.type)) return;
    this.saved.set(null);
    if (await this.moving.run(() => this.repository.move(id, slot))) {
      this.saved.set($localize`Comida movida.`);
    }
    this.data.reload();
  }

  private open(dialog: OpenDialog): void {
    this.saved.set(null);
    this.moving.error.set(null);
    this.action.error.set(null);
    this.dialog.set(dialog);
    afterNextRender(() => this.dialogRef().open(), { injector: this.injector });
  }

  private async finish(
    message: string,
    task: (dialog: OpenDialog, householdId: string) => Promise<void>,
  ): Promise<void> {
    const dialog = this.dialog();
    const householdId = this.context.active()?.id;
    if (!dialog || !householdId) return;
    if (!(await this.action.run(() => task(dialog, householdId)))) return;
    this.close();
    this.saved.set(message);
    this.data.reload();
  }
}

function warning(name: string, codes: readonly string[]): string {
  const labels = ALLERGENS.filter((a) => codes.includes(a.code)).map((a) => a.label);
  return $localize`${name} ha declarado alergia o intolerancia a: ${labels.join(', ')}.`;
}
