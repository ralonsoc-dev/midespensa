import { Component, computed, inject, linkedSignal, resource } from '@angular/core';
import { FormField, applyEach, form, submit, validate } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { CatalogRepository } from '@features/inventory';
import { todayIn } from '@shared/domain/dates';
import { formatMoney, sumMoney } from '@shared/domain/money';
import { UNITS } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { NumberField } from '@shared/ui/number-field';
import { PageHeader } from '@shared/ui/page-header';
import { ProductPicker } from '@shared/ui/product-picker';
import { SelectField, SelectOption } from '@shared/ui/select-field';
import { TextField } from '@shared/ui/text-field';
import { PurchaseRequest, PurchasesRepository } from '../data/purchases.repository';
import { ShoppingRepository } from '../data/shopping.repository';
import { PurchaseDraft, drafts, unlisted } from '../domain/purchase';
import { ShoppingItem } from '../domain/shopping-list';
import { priceError, purchaseRules } from '../ui/purchase-rules';

type Model = Omit<PurchaseRequest, 'total'> & { total: number | null };

/**
 * RF-606: revisa lo marcado y lo convierte en una compra y en existencias.
 * RF-702: sin lista, lo comprado se añade aquí mismo.
 */
@Component({
  selector: 'app-confirm-page',
  imports: [
    Alert,
    Button,
    Card,
    ErrorState,
    FormField,
    LoadingState,
    NumberField,
    PageHeader,
    ProductPicker,
    RouterLink,
    SelectField,
    TextField,
  ],
  templateUrl: './confirm.page.html',
})
export class ConfirmPage {
  private readonly lists = inject(ShoppingRepository);
  private readonly purchases = inject(PurchasesRepository);
  private readonly catalog = inject(CatalogRepository);
  private readonly context = inject(HouseholdContext);
  private readonly router = inject(Router);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  /** La misma en cada reintento: no se guarda dos veces (RN-23). */
  private readonly key = crypto.randomUUID();

  protected readonly listed = this.id !== null;
  protected readonly heading = this.listed
    ? $localize`Confirmar compra`
    : $localize`Registrar compra`;
  protected readonly back = ['/compra', this.id ?? 'compras'];
  protected readonly action = new Action();
  protected readonly estimate = $localize`Es una estimación: comprueba el envase.`;
  protected readonly today = computed(() =>
    todayIn(this.context.active()?.timezone ?? 'Europe/Madrid'),
  );

  /** No se actualiza en directo para no cambiar lo que se está escribiendo. */
  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: householdId }) => {
      const [found, products, places, stores] = await Promise.all([
        this.id ? this.lists.list(householdId, this.id) : null,
        this.catalog.products(householdId),
        this.catalog.places(householdId, 'locations'),
        this.purchases.stores(householdId),
      ]);
      const items = found && !found.list.archived ? found.items : [];
      const locations: SelectOption[] = [
        { value: '', label: $localize`Sin ubicación` },
        ...places.filter((p) => !p.archived).map((p) => ({ value: p.id, label: p.name })),
      ];
      return { items, products, places, locations, stores };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });

  protected readonly lines = linkedSignal(() =>
    this.data.hasValue() ? this.draft(this.data.value().items) : [],
  );
  protected readonly model = linkedSignal<Model>(() => ({
    store: '',
    date: this.today(),
    total: null,
    lines: (this.data.hasValue() ? this.draft(this.data.value().items) : []).map(toLine),
  }));
  protected readonly form = form(this.model, (path) => {
    purchaseRules(path, this.today);
    applyEach(path.lines, (line) => {
      validate(line.quantity, ({ value, valueOf }) => {
        const quantity = value();
        const id = valueOf(line.itemId);
        if (!this.lines().find((l) => l.itemId === id)?.stocked) return undefined;
        if (quantity === null) {
          return { kind: 'required', message: $localize`Escribe cuánto has comprado.` };
        }
        return quantity >= 0.001 && quantity <= 1_000_000
          ? undefined
          : { kind: 'range', message: $localize`Revisa la cantidad.` };
      });
      validate(line.price, ({ value }) => priceError(value()));
    });
  });
  protected readonly totalHint = computed(() => {
    const sum = sumMoney(this.model().lines.map((line) => line.price));
    return sum ? $localize`Los precios de abajo suman ${formatMoney(sum)}.` : '';
  });

  protected readonly backLabel = this.listed ? $localize`Volver a la lista` : $localize`Cancelar`;

  protected removeLabel({ name }: PurchaseDraft): string {
    return $localize`Quitar ${name}`;
  }

  protected neededHint({ needed }: PurchaseDraft): string {
    return needed ? $localize`En la lista: ${needed}` : '';
  }

  protected units({ units }: PurchaseDraft): SelectOption[] {
    return units.map((code) => ({ value: code, label: UNITS[code].symbol }));
  }

  protected add(what: Pick<ShoppingItem, 'productId' | 'description'>): void {
    const added = this.draft([unlisted(crypto.randomUUID(), what)]);
    this.lines.update((lines) => [...lines, ...added]);
    this.model.update((model) => ({ ...model, lines: [...model.lines, ...added.map(toLine)] }));
  }

  protected remove(id: string): void {
    this.lines.update((lines) => lines.filter((line) => line.itemId !== id));
    this.model.update((model) => ({
      ...model,
      lines: model.lines.filter((line) => line.itemId !== id),
    }));
  }

  private draft(items: readonly ShoppingItem[]): PurchaseDraft[] {
    const data = this.data.value();
    return data ? drafts(items, data.products, data.places, this.today()) : [];
  }

  protected async send(event: Event): Promise<void> {
    event.preventDefault();
    this.action.error.set(null);
    const valid = await submit(this.form, async () => {
      const householdId = this.context.active()?.id;
      if (!householdId) return;
      const model = { ...this.model(), total: this.model().total ?? 0 };
      const drafted = new Map(this.lines().map((line) => [line.itemId, line]));
      let purchaseId = '';
      const saved = await this.action.run(async () => {
        purchaseId = this.id
          ? await this.purchases.confirm(this.key, this.id, model)
          : await this.purchases.register(this.key, householdId, {
              ...model,
              lines: model.lines.map((line) => ({
                ...line,
                productId: drafted.get(line.itemId)?.productId ?? null,
                name: drafted.get(line.itemId)?.name ?? '',
              })),
            });
      });
      if (saved) {
        await this.router.navigate(['/compra/compras', purchaseId], {
          state: { saved: this.lines().some((line) => line.stocked) ? 'stocked' : 'saved' },
          replaceUrl: true,
        });
      }
    });
    if (!valid && !this.action.error()) {
      this.action.error.set($localize`Revisa los campos señalados.`);
    }
  }
}

function toLine({ itemId, quantity, unit, price, locationId, expiresOn }: PurchaseDraft) {
  return { itemId, quantity, unit, price, locationId, expiresOn };
}
