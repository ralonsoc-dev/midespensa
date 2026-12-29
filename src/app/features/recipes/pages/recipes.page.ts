import { Component, computed, inject, resource, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChefHat, LucideHeart, LucideTriangleAlert } from '@lucide/angular';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { CatalogRepository, StockRepository, withStock } from '@features/inventory';
import { todayIn } from '@shared/domain/dates';
import { matches } from '@shared/domain/search';
import { Badge } from '@shared/ui/badge';
import { Button } from '@shared/ui/button';
import { EmptyState } from '@shared/ui/empty-state';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { SelectField } from '@shared/ui/select-field';
import { RecipesRepository } from '../data/recipes.repository';
import { AVAILABILITY_LABELS, classify, missingProducts } from '../domain/availability';
import { formatMinutes, totalMinutes } from '../domain/recipe';

@Component({
  selector: 'app-recipes-page',
  imports: [
    Badge,
    Button,
    EmptyState,
    ErrorState,
    LoadingState,
    LucideChefHat,
    LucideHeart,
    LucideTriangleAlert,
    PageHeader,
    RouterLink,
    SelectField,
  ],
  template: `
    <app-page-header heading="Recetas" i18n-heading>
      <a appButton routerLink="nueva" i18n>Nueva receta</a>
    </app-page-header>

    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="data.reload()" />
    } @else if (!data.hasValue()) {
      <app-loading-state />
    } @else if (!data.value().length) {
      <app-empty-state
        [icon]="icon"
        heading="Tu recetario está vacío"
        i18n-heading
        message="Guarda tu primera receta y sabrás si puedes cocinarla con lo que hay en casa."
        i18n-message
      />
    } @else {
      <div class="mb-6 flex flex-col gap-4">
        <input
          #search
          type="search"
          class="min-h-11 w-full rounded-xl border border-border bg-surface px-3"
          placeholder="Buscar una receta"
          i18n-placeholder
          aria-label="Buscar una receta"
          i18n-aria-label
          [value]="query()"
          (input)="query.set(search.value)"
        />
        <div class="grid gap-4 sm:grid-cols-3">
          <app-select-field
            label="Qué tengo"
            i18n-label
            [options]="availabilityOptions"
            [(value)]="availability"
          />
          <app-select-field label="Etiqueta" i18n-label [options]="tagOptions()" [(value)]="tag" />
          <app-select-field label="Tiempo" i18n-label [options]="timeOptions" [(value)]="time" />
        </div>
        <label class="flex min-h-11 items-center gap-3">
          <input
            #favorites
            type="checkbox"
            class="size-4 accent-primary"
            [checked]="onlyFavorites()"
            (change)="onlyFavorites.set(favorites.checked)"
          />
          <span i18n>Solo mis favoritas</span>
        </label>
        @if (hasArchived()) {
          <label class="flex min-h-11 items-center gap-3">
            <input
              #archivedBox
              type="checkbox"
              class="size-4 accent-primary"
              [checked]="archived()"
              (change)="archived.set(archivedBox.checked)"
            />
            <span i18n>Ver las archivadas</span>
          </label>
        }
      </div>

      <p class="sr-only" role="status" i18n>{{ visible().length }} recetas</p>
      <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        @for (recipe of visible(); track recipe.id) {
          <li>
            <a
              [routerLink]="recipe.id"
              class="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface hover:border-primary"
            >
              @if (recipe.photo) {
                <img
                  class="aspect-video w-full object-cover"
                  alt=""
                  loading="lazy"
                  [src]="recipe.photo"
                />
              } @else {
                <span
                  class="hidden aspect-video w-full place-items-center bg-surface-muted text-text-muted sm:grid"
                >
                  <svg lucideChefHat class="size-10"></svg>
                </span>
              }
              <span class="flex flex-1 flex-col items-start gap-2 p-4">
                <span class="flex w-full items-start justify-between gap-2 font-medium">
                  {{ recipe.title }}
                  @if (recipe.favorite) {
                    <svg lucideHeart class="size-5 shrink-0 fill-current text-primary"></svg>
                    <span class="sr-only" i18n>Favorita</span>
                  }
                </span>
                @if (recipe.minutes !== null) {
                  <span class="text-sm text-text-muted">{{ minutes(recipe.minutes) }}</span>
                }
                @if (recipe.status; as status) {
                  <app-badge class="mt-auto" [kind]="status === 'ready' ? 'notice' : 'danger'">
                    @if (status !== 'ready') {
                      <svg lucideTriangleAlert class="size-4"></svg>
                    }
                    {{ labels[status] }}
                  </app-badge>
                }
              </span>
            </a>
          </li>
        } @empty {
          <li class="text-text-muted" i18n>Ninguna receta cumple esos filtros.</li>
        }
      </ul>
    }
  `,
})
export class RecipesPage {
  private readonly repository = inject(RecipesRepository);
  private readonly catalog = inject(CatalogRepository);
  private readonly stock = inject(StockRepository);
  private readonly context = inject(HouseholdContext);
  protected readonly icon = LucideChefHat;
  protected readonly labels = AVAILABILITY_LABELS;
  protected readonly minutes = formatMinutes;

  protected readonly query = signal('');
  protected readonly availability = signal('');
  protected readonly tag = signal('');
  protected readonly time = signal('');
  protected readonly onlyFavorites = signal(false);
  protected readonly archived = signal(false);
  protected readonly hasArchived = computed(
    () => this.data.hasValue() && this.data.value().some((r) => r.archived),
  );
  protected readonly availabilityOptions = [
    { value: '', label: $localize`Todas` },
    ...Object.entries(AVAILABILITY_LABELS).map(([value, label]) => ({ value, label })),
  ];
  protected readonly timeOptions = [
    { value: '', label: $localize`Cualquiera` },
    ...[15, 30, 60].map((limit) => ({
      value: `${limit}`,
      label: $localize`Hasta ${formatMinutes(limit)}`,
    })),
  ];

  protected readonly data = resource({
    params: () => this.context.active() ?? undefined,
    loader: async ({ params: household }) => {
      const [recipes, products, lots] = await Promise.all([
        this.repository.list(household.id),
        this.catalog.products(household.id),
        this.stock.lots(household.id),
      ]);
      const urls = await this.repository.photoUrls(recipes.map((r) => r.photoPath));
      const stocked = withStock(
        products,
        lots,
        todayIn(household.timezone),
        household.expiryWarningDays,
      );
      const byId = new Map(stocked.map((p) => [p.id, p]));
      return recipes.map((recipe) => ({
        ...recipe,
        minutes: totalMinutes(recipe),
        status: classify(recipe, missingProducts(recipe, recipe.servings, byId)),
        photo: recipe.photoPath ? (urls.get(recipe.photoPath) ?? null) : null,
      }));
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly tagOptions = computed(() => {
    const recipes = this.data.hasValue() ? this.data.value() : [];
    const tags = [...new Set(recipes.flatMap((r) => r.tags))];
    return [
      { value: '', label: $localize`Todas` },
      ...tags.sort((a, b) => a.localeCompare(b, 'es')).map((t) => ({ value: t, label: t })),
    ];
  });
  protected readonly visible = computed(() => {
    const limit = this.time() ? Number(this.time()) : null;
    return (this.data.hasValue() ? this.data.value() : []).filter(
      (r) =>
        r.archived === this.archived() &&
        matches(r.title, this.query()) &&
        (!this.availability() || r.status === this.availability()) &&
        (!this.tag() || r.tags.includes(this.tag())) &&
        (limit === null || (r.minutes !== null && r.minutes <= limit)) &&
        (!this.onlyFavorites() || r.favorite),
    );
  });
}
