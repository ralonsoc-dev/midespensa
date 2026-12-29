import {
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import {
  FormField,
  applyEach,
  form,
  maxLength,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { CatalogRepository, DisplayUnit, Product } from '@features/inventory';
import { moveItem } from '@shared/domain/lists';
import { UNITS } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { Dialog } from '@shared/ui/dialog';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { MoveButtons } from '@shared/ui/move-buttons';
import { NumberField } from '@shared/ui/number-field';
import { PageHeader } from '@shared/ui/page-header';
import { ProductPicker } from '@shared/ui/product-picker';
import { SelectField } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { TextareaField } from '@shared/ui/textarea-field';
import { RecipesRepository } from '../data/recipes.repository';
import { reducePhoto } from '../data/reduce-photo';
import { parseTags } from '../domain/recipe';
import {
  IngredientRow,
  StepRow,
  fromRecipeForm,
  rowProblem,
  toRecipeForm,
} from '../domain/recipe-form';
import {
  EquivalenceForm,
  EquivalenceValue,
  QuickProduct,
  QuickProductForm,
} from '../ui/product-form';

/** `path` es la foto ya guardada; `blob`, la elegida que se subirá al guardar. */
interface Photo {
  path: string | null;
  url: string | null;
  blob: Blob | null;
}

type OpenDialog =
  | { kind: 'product'; name: string }
  | { kind: 'equivalence'; product: Product; missing: (keyof EquivalenceValue)[] };

function wholeNumber(min: number, max: number) {
  return ({ value }: { value: () => number | null }) => {
    const number = value();
    return number === null || (Number.isInteger(number) && number >= min && number <= max)
      ? undefined
      : { kind: 'whole', message: $localize`Escribe un número entero entre ${min} y ${max}.` };
  };
}

@Component({
  selector: 'app-recipe-form-page',
  imports: [
    Alert,
    Button,
    Card,
    Dialog,
    EquivalenceForm,
    ErrorState,
    FormField,
    LoadingState,
    MoveButtons,
    NumberField,
    PageHeader,
    ProductPicker,
    QuickProductForm,
    RouterLink,
    SelectField,
    TextField,
    TextareaField,
  ],
  templateUrl: './recipe-form.page.html',
})
export class RecipeFormPage {
  private readonly repository = inject(RecipesRepository);
  private readonly catalog = inject(CatalogRepository);
  private readonly context = inject(HouseholdContext);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly route = inject(ActivatedRoute).snapshot;
  private readonly dialogRef = viewChild(Dialog);

  protected readonly editing = this.route.paramMap.get('id');
  /** Receta de la que se parte: la que se edita o la que se duplica. */
  private readonly source = this.editing ?? this.route.queryParamMap.get('desde');
  /** Se decide aquí para poder subir la foto antes y para que reintentar no duplique la receta. */
  private readonly recipeId = this.editing ?? crypto.randomUUID();

  protected readonly heading = this.editing ? $localize`Editar receta` : $localize`Nueva receta`;
  protected readonly productHeading = $localize`Nuevo producto`;
  protected readonly equivalenceHeading = $localize`Equivalencia`;
  protected readonly back = this.source ? `/recetas/${this.source}` : '/recetas';
  protected readonly unitOptions = Object.entries(UNITS).map(([value, { symbol }]) => ({
    value,
    label: symbol,
  }));
  protected readonly action = new Action();
  protected readonly photoAction = new Action();
  protected readonly dialogAction = new Action();
  protected readonly dialog = signal<OpenDialog | null>(null);

  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: householdId }) => {
      const [recipe, products, categories] = await Promise.all([
        this.source ? this.repository.get(householdId, this.source) : null,
        this.catalog.products(householdId),
        this.catalog.places(householdId, 'categories'),
      ]);
      const urls = await this.repository.photoUrls([recipe?.photoPath ?? null]);
      return { recipe, products, categories, urls };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly notFound = computed(
    () => !!this.source && this.data.hasValue() && !this.data.value().recipe,
  );
  protected readonly products = linkedSignal<readonly Product[]>(() =>
    this.data.hasValue() ? this.data.value().products : [],
  );
  private readonly byId = computed(() => new Map(this.products().map((p) => [p.id, p])));
  protected readonly categories = computed(() => [
    { value: '', label: $localize`Sin categoría` },
    ...(this.data.hasValue() ? this.data.value().categories : [])
      .filter((c) => !c.archived)
      .map((c) => ({ value: c.id, label: c.name })),
  ]);

  protected readonly photo = linkedSignal<Photo>(() => {
    const data = this.data.hasValue() ? this.data.value() : null;
    const path = data?.recipe?.photoPath ?? null;
    return { path, url: path ? (data?.urls.get(path) ?? null) : null, blob: null };
  });
  protected readonly model = linkedSignal(() => {
    const data = this.data.hasValue() ? this.data.value() : null;
    const products = new Map((data?.products ?? []).map((p) => [p.id, p]));
    return toRecipeForm(data?.recipe ?? null, products);
  });
  protected readonly form = form(this.model, (path) => {
    required(path.title, { message: $localize`Escribe un título.` });
    maxLength(path.title, 120, { message: $localize`Usa 120 caracteres como máximo.` });
    maxLength(path.description, 2000, { message: $localize`Usa 2000 caracteres como máximo.` });
    validate(path.servings, ({ value }) =>
      value() === null ? { kind: 'required', message: $localize`Indica las raciones.` } : undefined,
    );
    validate(path.servings, wholeNumber(1, 100));
    validate(path.prepMinutes, wholeNumber(0, 2880));
    validate(path.cookMinutes, wholeNumber(0, 2880));
    validate(path.tags, ({ value }) => {
      const tags = parseTags(value());
      return tags.length > 20 || tags.some((tag) => tag.length > 30)
        ? { kind: 'tags', message: $localize`Usa hasta 20 etiquetas de 30 caracteres.` }
        : undefined;
    });
    applyEach(path.ingredients, (row) => {
      validate(row.quantity, ({ value }) => {
        const quantity = value();
        return quantity === null || (quantity >= 0.001 && quantity <= 1_000_000)
          ? undefined
          : { kind: 'range', message: $localize`Revisa la cantidad.` };
      });
      validate(row.unit, ({ value, valueOf }) =>
        rowProblem(
          { quantity: valueOf(row.quantity), unit: value() },
          this.byId().get(valueOf(row.productId)),
        ).length
          ? { kind: 'equivalence', message: '' }
          : undefined,
      );
      maxLength(row.note, 120, { message: $localize`Usa 120 caracteres como máximo.` });
    });
    applyEach(path.steps, (step) => {
      required(step.instruction, { message: $localize`Escribe el paso o quítalo.` });
      maxLength(step.instruction, 2000, { message: $localize`Usa 2000 caracteres como máximo.` });
      validate(step.minutes, wholeNumber(1, 2880));
    });
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.releasePreview());
  }

  protected product(id: string): Product | undefined {
    return this.byId().get(id);
  }

  protected problem(row: IngredientRow): (keyof EquivalenceValue)[] {
    return rowProblem(row, this.product(row.productId));
  }

  // Ingredientes y pasos ------------------------------------------------------

  protected addIngredient(productId: string): void {
    const unit = this.product(productId)?.displayUnit ?? 'g';
    this.model.update((m) => ({
      ...m,
      ingredients: [
        ...m.ingredients,
        { productId, quantity: null, unit, optional: false, note: '' },
      ],
    }));
  }

  protected moveIngredient(index: number, step: -1 | 1): void {
    this.model.update((m) => ({ ...m, ingredients: moveItem(m.ingredients, index, step) }));
  }

  protected removeIngredient(index: number): void {
    this.model.update((m) => ({ ...m, ingredients: without<IngredientRow>(m.ingredients, index) }));
  }

  protected addStep(): void {
    this.model.update((m) => ({ ...m, steps: [...m.steps, { instruction: '', minutes: null }] }));
  }

  protected moveStep(index: number, step: -1 | 1): void {
    this.model.update((m) => ({ ...m, steps: moveItem(m.steps, index, step) }));
  }

  protected removeStep(index: number): void {
    this.model.update((m) => ({ ...m, steps: without<StepRow>(m.steps, index) }));
  }

  // Alta de productos y equivalencias -----------------------------------------

  protected open(dialog: OpenDialog): void {
    this.dialogAction.error.set(null);
    this.dialog.set(dialog);
    afterNextRender(() => this.dialogRef()?.open(), { injector: this.injector });
  }

  protected askEquivalence(row: IngredientRow): void {
    const product = this.product(row.productId);
    if (product) this.open({ kind: 'equivalence', product, missing: this.problem(row) });
  }

  protected closeDialog(): void {
    this.dialogRef()?.close();
  }

  protected async createProduct(value: QuickProduct): Promise<void> {
    const householdId = this.context.active()?.id;
    if (!householdId) return;
    const saved = await this.dialogAction.run(async () => {
      const product = await this.catalog.createProduct(householdId, {
        name: value.name.trim(),
        displayUnit: value.displayUnit as DisplayUnit,
        categoryId: value.categoryId || null,
        minStock: 0,
        tracksInventory: true,
        unitWeight: null,
        density: null,
        allergens: [],
        locationId: null,
        shelfLifeDays: null,
      });
      this.products.update((products) => [...products, product]);
      this.addIngredient(product.id);
    });
    if (saved) this.closeDialog();
  }

  protected async saveEquivalence(product: Product, value: EquivalenceValue): Promise<void> {
    const equivalences = {
      unitWeight: value.unitWeight ?? product.unitWeight,
      density: value.density ?? product.density,
    };
    const saved = await this.dialogAction.run(async () => {
      await this.catalog.setEquivalences(product.id, equivalences);
      this.products.update((products) =>
        products.map((p) => (p.id === product.id ? { ...p, ...equivalences } : p)),
      );
    });
    if (saved) this.closeDialog();
  }

  // Foto ----------------------------------------------------------------------

  protected async pickPhoto(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // Permite volver a elegir el mismo archivo.
    input.value = '';
    if (!file) return;
    await this.photoAction.run(async () => {
      const blob = await reducePhoto(file);
      this.releasePreview();
      this.photo.set({ path: null, url: URL.createObjectURL(blob), blob });
    });
  }

  protected removePhoto(): void {
    this.releasePreview();
    this.photo.set({ path: null, url: null, blob: null });
  }

  private releasePreview(): void {
    const { url } = this.photo();
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
  }

  /** Deja la foto en la carpeta de esta receta. Al reintentar no la sube otra vez. */
  private async storePhoto(householdId: string): Promise<string | null> {
    const { path, blob } = this.photo();
    let stored = path;
    if (blob) stored = await this.repository.uploadPhoto(householdId, this.recipeId, blob);
    else if (path && !this.editing && !path.startsWith(`${householdId}/${this.recipeId}/`)) {
      stored = await this.repository.copyPhoto(path, householdId, this.recipeId);
    }
    if (stored !== path) this.photo.update((photo) => ({ ...photo, path: stored, blob: null }));
    return stored;
  }

  // Guardar -------------------------------------------------------------------

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.action.error.set(null);
    await submit(this.form, async () => {
      const householdId = this.context.active()?.id;
      if (!householdId) return;
      const content = fromRecipeForm(this.form().value());
      const previous = this.editing ? (this.data.value()?.recipe?.photoPath ?? null) : null;
      const saved = await this.action.run(async () => {
        const photoPath = await this.storePhoto(householdId);
        await this.repository.save(householdId, { ...content, id: this.recipeId, photoPath });
        if (previous && previous !== photoPath) await this.repository.removePhoto(previous);
      });
      if (saved) await this.router.navigate(['/recetas', this.recipeId]);
    });
    if (this.form().invalid()) {
      this.action.error.set($localize`Revisa los campos marcados.`);
    }
  }
}

function without<T>(items: readonly T[], index: number): T[] {
  return items.filter((_, i) => i !== index);
}
