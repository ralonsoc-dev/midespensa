import { Component, computed, inject, linkedSignal, resource, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucideHeart, LucideMinus, LucidePlus, LucideTriangleAlert } from '@lucide/angular';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { CatalogRepository, StockRepository, StockedProduct, withStock } from '@features/inventory';
import { ALLERGENS } from '@shared/domain/allergens';
import { todayIn } from '@shared/domain/dates';
import { formatAmount, formatQuantity } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Badge } from '@shared/ui/badge';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { ConfirmDialog } from '@shared/ui/confirm-dialog';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { RecipesRepository } from '../data/recipes.repository';
import { AVAILABILITY_LABELS, classify, missingProducts } from '../domain/availability';
import { Ingredient, formatMinutes, scale } from '../domain/recipe';

const MAX_DINERS = 100;

@Component({
  selector: 'app-recipe-page',
  imports: [
    Alert,
    Badge,
    Button,
    Card,
    ConfirmDialog,
    ErrorState,
    LoadingState,
    LucideHeart,
    LucideMinus,
    LucidePlus,
    LucideTriangleAlert,
    PageHeader,
    RouterLink,
  ],
  templateUrl: './recipe.page.html',
})
export class RecipePage {
  private readonly repository = inject(RecipesRepository);
  private readonly catalog = inject(CatalogRepository);
  private readonly stock = inject(StockRepository);
  private readonly context = inject(HouseholdContext);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required(ConfirmDialog);
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly action = new Action();
  protected readonly removal = new Action();
  protected readonly minutes = formatMinutes;
  protected readonly labels = AVAILABILITY_LABELS;
  protected readonly maxDiners = MAX_DINERS;

  protected readonly data = resource({
    params: () => this.context.active() ?? undefined,
    loader: async ({ params: household }) => {
      const [recipe, products, lots] = await Promise.all([
        this.repository.get(household.id, this.id),
        this.catalog.products(household.id),
        this.stock.lots(household.id),
      ]);
      const urls = await this.repository.photoUrls([recipe?.photoPath ?? null]);
      const stocked = withStock(
        products,
        lots,
        todayIn(household.timezone),
        household.expiryWarningDays,
      );
      return {
        recipe,
        products: new Map<string, StockedProduct>(stocked.map((p) => [p.id, p])),
        photo: recipe?.photoPath ? (urls.get(recipe.photoPath) ?? null) : null,
      };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly recipe = computed(() =>
    this.data.hasValue() ? this.data.value().recipe : null,
  );
  protected readonly heading = computed(() => this.recipe()?.title ?? $localize`Receta`);

  /** RF-504: cambia lo que se ve, no la receta. */
  protected readonly diners = linkedSignal(() => this.recipe()?.servings ?? 1);

  private readonly missing = computed(() => {
    const recipe = this.recipe();
    const data = this.data.value();
    return recipe && data ? missingProducts(recipe, this.diners(), data.products) : [];
  });
  protected readonly availability = computed(() => {
    const recipe = this.recipe();
    return recipe && classify(recipe, this.missing());
  });
  protected readonly shortages = computed(() =>
    this.missing().map(({ productId, quantity }) => {
      const product = this.product(productId);
      return {
        id: productId,
        name: product?.name ?? '',
        quantity: product ? formatQuantity(quantity, product.displayUnit) : '',
      };
    }),
  );
  protected readonly allergens = computed(() => {
    const codes = new Set(
      this.recipe()?.ingredients.flatMap((i) => this.product(i.productId)?.allergens ?? []),
    );
    return ALLERGENS.filter((a) => codes.has(a.code))
      .map((a) => a.label)
      .join(', ');
  });

  protected product(id: string): StockedProduct | undefined {
    return this.data.value()?.products.get(id);
  }

  protected amount({ quantity, unit }: Ingredient): string {
    const servings = this.recipe()?.servings ?? 1;
    return quantity === null || !unit
      ? $localize`al gusto`
      : formatAmount(scale(quantity, servings, this.diners()), unit);
  }

  protected setDiners(diners: number): void {
    if (Number.isInteger(diners) && diners >= 1 && diners <= MAX_DINERS) this.diners.set(diners);
  }

  protected async toggleFavorite(): Promise<void> {
    const householdId = this.context.active()?.id;
    const favorite = !this.recipe()?.favorite;
    if (!householdId) return;
    const diners = this.diners();
    const saved = await this.action.run(() =>
      this.repository.setFavorite(householdId, this.id, favorite),
    );
    if (!saved) return;
    this.data.update((data) =>
      data?.recipe ? { ...data, recipe: { ...data.recipe, favorite } } : data,
    );
    // Marcar una favorita no debe cambiar los comensales elegidos.
    this.diners.set(diners);
  }

  protected async restore(): Promise<void> {
    if (await this.action.run(() => this.repository.archive(this.id, false))) this.data.reload();
  }

  protected askRemoval(): void {
    this.removal.error.set(null);
    this.dialog().open();
  }

  protected async remove(): Promise<void> {
    const recipe = this.recipe();
    if (!recipe || !(await this.removal.run(() => this.repository.delete(recipe)))) return;
    this.dialog().close();
    await this.router.navigateByUrl('/recetas');
  }
}
