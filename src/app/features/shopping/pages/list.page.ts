import {
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { LucidePencil } from '@lucide/angular';
import { AuthService } from '@core/auth/auth.service';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { liveResource } from '@core/household/live-resource';
import { OfflineListStore } from '@core/offline/data/offline-list.store';
import { OfflineLink } from '@core/offline/offline-link';
import { CatalogRepository, Product } from '@features/inventory';
import { formatShortDay, todayIn } from '@shared/domain/dates';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { ConfirmDialog } from '@shared/ui/confirm-dialog';
import { Dialog } from '@shared/ui/dialog';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { ProductPicker } from '@shared/ui/product-picker';
import { ShoppingRepository } from '../data/shopping.repository';
import {
  ActualDetails,
  GenerateOptions,
  ItemDetails,
  ItemView,
  defaultOptions,
  groupItems,
} from '../domain/shopping-list';
import { GenerateForm } from '../ui/generate-form';
import { ItemForm } from '../ui/item-form';
import { ListForm } from '../ui/list-form';

/** Los datos se copian al abrir: un cambio de otra persona no borra lo que se está escribiendo. */
type OpenDialog =
  | { kind: 'item'; item: ItemView }
  | { kind: 'generate'; initial: GenerateOptions }
  | { kind: 'settings'; name: string; archived: boolean };

@Component({
  selector: 'app-list-page',
  imports: [
    Alert,
    Button,
    ConfirmDialog,
    Dialog,
    ErrorState,
    GenerateForm,
    ItemForm,
    ListForm,
    LoadingState,
    LucidePencil,
    OfflineLink,
    PageHeader,
    ProductPicker,
    RouterLink,
  ],
  templateUrl: './list.page.html',
})
export class ListPage {
  private readonly repository = inject(ShoppingRepository);
  private readonly catalogRepository = inject(CatalogRepository);
  private readonly context = inject(HouseholdContext);
  private readonly auth = inject(AuthService);
  private readonly offline = inject(OfflineListStore);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly dialogRef = viewChild.required(Dialog);
  private readonly confirm = viewChild.required(ConfirmDialog);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  /** Las líneas se guardan en orden aunque se toquen muchas seguidas. */
  private queue: Promise<unknown> = Promise.resolve();
  /** Marcas que aún no ha confirmado el servidor. */
  private readonly pending = signal<ReadonlyMap<string, boolean>>(new Map());

  protected readonly action = new Action();
  protected readonly line = new Action();
  protected readonly saved = signal<string | null>(null);
  protected readonly dialog = signal<OpenDialog | null>(null);
  protected readonly day = formatShortDay;
  protected readonly updateLabel = $localize`Actualizar desde el menú`;
  protected readonly addLabel = $localize`Añadir desde el menú`;
  protected readonly archiveLabel = $localize`Archivar lista`;
  protected readonly restoreLabel = $localize`Recuperar lista`;
  protected readonly today = computed(() =>
    todayIn(this.context.active()?.timezone ?? 'Europe/Madrid'),
  );

  private readonly live = liveResource({
    tables: ['shopping_lists', 'shopping_list_items'],
    params: () => this.context.active()?.id,
    loader: async (householdId) => ({ found: await this.repository.list(householdId, this.id) }),
  });
  protected readonly data = this.live.data;
  protected readonly catalog = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: householdId }) => {
      const [products, categories] = await Promise.all([
        this.catalogRepository.products(householdId),
        this.catalogRepository.places(householdId, 'categories'),
      ]);
      return { products, categories };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error() ?? this.catalog.error();
    return error ? errorMessage(error) : null;
  });
  private readonly found = computed(() =>
    this.data.hasValue() ? this.data.value().found : undefined,
  );
  protected readonly list = computed(() => this.found()?.list);
  protected readonly heading = computed(() => this.list()?.name ?? $localize`Lista de la compra`);
  protected readonly items = computed(() =>
    (this.found()?.items ?? [])
      .filter((item) => !item.purchased)
      .map((item) => ({ ...item, checked: this.pending().get(item.id) ?? item.checked })),
  );
  protected readonly checked = computed(() => this.items().filter((item) => item.checked).length);
  protected readonly products = computed(() =>
    this.catalog.hasValue() ? this.catalog.value().products : [],
  );
  protected readonly groups = computed(() =>
    groupItems(
      this.items(),
      this.products(),
      this.catalog.hasValue() ? this.catalog.value().categories : [],
    ),
  );
  /** Lo que ya entró en una compra. */
  protected readonly bought = computed(() =>
    groupItems(
      (this.found()?.items ?? []).filter((item) => item.purchased),
      this.products(),
      [],
    ).flatMap((group) => group.items),
  );
  protected readonly dialogHeading = computed(() => {
    const dialog = this.dialog();
    if (dialog?.kind === 'item') return dialog.item.name;
    if (dialog?.kind === 'generate')
      return this.list()?.generated ? this.updateLabel : this.addLabel;
    return $localize`Opciones de la lista`;
  });

  constructor() {
    // RF-607: se guarda cada vez que llega algo confirmado por el servidor.
    effect(() => {
      const found = this.found();
      const userId = this.auth.user()?.id;
      const householdId = this.context.active()?.id;
      if (found === undefined || !userId || !householdId || !this.catalog.hasValue()) return;
      if (!found || found.list.archived) {
        this.offline.keepIf((list) => list.listId !== this.id);
        return;
      }
      const { products, categories } = this.catalog.value();
      const pending = found.items.filter((item) => !item.purchased);
      this.offline.save({
        userId,
        householdId,
        listId: this.id,
        name: found.list.name,
        savedAt: new Date().toISOString(),
        groups: groupItems(pending, products, categories).map((group) => ({
          name: group.name,
          items: group.items.map(({ name, amount, reason, checked }) => ({
            name,
            amount,
            reason,
            checked,
          })),
        })),
      });
    });
  }

  protected product(id: string | null): Product | null {
    return this.products().find((p) => p.id === id) ?? null;
  }

  protected editLabel(name: string): string {
    return $localize`Cambiar ${name}`;
  }

  protected retry(): void {
    if (this.data.error()) this.data.reload();
    if (this.catalog.error()) this.catalog.reload();
  }

  protected add(target: Pick<ItemDetails, 'productId' | 'description'>): void {
    const householdId = this.context.active()?.id;
    if (!householdId) return;
    this.saved.set(null);
    const id = crypto.randomUUID();
    const details = { ...target, quantity: null, unit: null };
    this.enqueue(async () => {
      // Quien compra no necesita ver dos veces lo mismo.
      const repeated = this.items().find(
        (item) => !item.checked && !item.auto && isSame(item, target),
      );
      if (repeated) {
        this.saved.set($localize`Ya estaba en la lista.`);
        return;
      }
      if (await this.line.run(() => this.repository.addItem(householdId, this.id, id, details))) {
        await this.live.refresh();
      }
    });
  }

  /** Se ve al momento y se deshace si el servidor lo rechaza. */
  protected check(id: string, checked: boolean): void {
    this.saved.set(null);
    this.pending.update((pending) => new Map(pending).set(id, checked));
    this.enqueue(async () => {
      if (await this.line.run(() => this.repository.checkItem(id, checked))) {
        this.data.update((data) =>
          data?.found
            ? {
                found: {
                  ...data.found,
                  items: data.found.items.map((item) =>
                    item.id === id ? { ...item, checked } : item,
                  ),
                },
              }
            : data,
        );
      } else {
        void this.live.refresh();
      }
      if (this.pending().get(id) !== checked) return;
      this.pending.update((pending) => {
        const rest = new Map(pending);
        rest.delete(id);
        return rest;
      });
    });
  }

  protected open(
    dialog: { kind: 'item'; item: ItemView } | { kind: 'generate' | 'settings' },
  ): void {
    const list = this.list();
    if (!list) return;
    this.saved.set(null);
    this.action.error.set(null);
    if (dialog.kind === 'item') this.dialog.set(dialog);
    else if (dialog.kind === 'settings')
      this.dialog.set({ kind: 'settings', name: list.name, archived: list.archived });
    else
      this.dialog.set({
        kind: 'generate',
        initial: defaultOptions(list.generated, this.today()),
      });
    afterNextRender(() => this.dialogRef().open(), { injector: this.injector });
  }

  protected close(): void {
    this.dialogRef().close();
  }

  /** Espera a que se guarden las últimas marcas: son las que entran en la compra. */
  protected async purchase(): Promise<void> {
    await this.queue;
    if (this.checked()) await this.router.navigate(['/compra', this.id, 'confirmar']);
  }

  protected saveItem(item: ItemView, details: ItemDetails & ActualDetails): Promise<void> {
    return this.finish($localize`Guardado.`, () => this.repository.updateItem(item, details));
  }

  protected removeItem(id: string): Promise<void> {
    return this.finish($localize`Quitado de la lista.`, () => this.repository.removeItem(id));
  }

  protected generate(options: GenerateOptions): Promise<void> {
    return this.finish($localize`Lista actualizada con tu menú.`, async () => {
      const householdId = this.context.active()?.id;
      if (householdId) {
        await this.repository.generate(householdId, this.id, this.heading(), options);
      }
    });
  }

  protected rename(name: string): Promise<void> {
    return this.finish($localize`Guardado.`, () => this.repository.rename(this.id, name));
  }

  protected archive(archived: boolean): Promise<void> {
    return this.finish(archived ? $localize`Lista archivada.` : $localize`Lista recuperada.`, () =>
      this.repository.archive(this.id, archived),
    );
  }

  protected askDelete(): void {
    this.close();
    this.action.error.set(null);
    this.confirm().open();
  }

  protected async delete(): Promise<void> {
    if (!(await this.action.run(() => this.repository.delete(this.id)))) return;
    this.confirm().close();
    await this.router.navigate(['/compra']);
  }

  private enqueue(task: () => Promise<void>): void {
    this.queue = this.queue.then(task);
  }

  private async finish(message: string, task: () => Promise<void>): Promise<void> {
    if (!(await this.action.run(task))) return;
    this.close();
    this.saved.set(message);
    await this.live.refresh();
  }
}

function isSame(
  item: Pick<ItemDetails, 'productId' | 'description'>,
  other: Pick<ItemDetails, 'productId' | 'description'>,
): boolean {
  return other.productId
    ? item.productId === other.productId
    : item.description?.toLowerCase() === other.description?.toLowerCase();
}
