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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { LucidePackageOpen, LucideTriangleAlert } from '@lucide/angular';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { formatDate, todayIn } from '@shared/domain/dates';
import { UnitCode, formatQuantity } from '@shared/domain/units';
import { Alert } from '@shared/ui/alert';
import { Badge } from '@shared/ui/badge';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { Dialog } from '@shared/ui/dialog';
import { EmptyState } from '@shared/ui/empty-state';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { SelectOption } from '@shared/ui/select-field';
import { CatalogRepository } from '../data/catalog.repository';
import { StockRepository } from '../data/stock.repository';
import { Lot, expiryStatus, withStock } from '../domain/stock';
import { StockForm, StockFormValue, StockMode } from '../ui/stock-form';

interface Operation {
  mode: StockMode;
  lot: Lot | null;
  /** Se crea al abrir el diálogo y se reutiliza si hay que reintentar (RN-23). */
  key: string;
}

@Component({
  selector: 'app-stock-page',
  imports: [
    Alert,
    Badge,
    Button,
    Card,
    Dialog,
    EmptyState,
    ErrorState,
    LoadingState,
    LucideTriangleAlert,
    PageHeader,
    RouterLink,
    StockForm,
  ],
  templateUrl: './stock.page.html',
})
export class StockPage {
  private readonly catalog = inject(CatalogRepository);
  private readonly stock = inject(StockRepository);
  private readonly context = inject(HouseholdContext);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required(Dialog);
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly icon = LucidePackageOpen;
  protected readonly action = new Action();
  protected readonly operation = signal<Operation | null>(null);
  protected readonly saved = signal<string | null>(null);
  protected readonly date = formatDate;

  protected readonly data = resource({
    params: () => this.context.active() ?? undefined,
    loader: async ({ params: household }) => {
      const [product, lots, places] = await Promise.all([
        this.catalog.product(household.id, this.id),
        this.stock.lots(household.id, this.id),
        this.catalog.places(household.id, 'locations'),
      ]);
      const today = todayIn(household.timezone);
      const warningDays = household.expiryWarningDays;
      return {
        product: product && (withStock([product], lots, today, warningDays)[0] ?? null),
        lots: lots.map((lot) => ({
          ...lot,
          location: places.find((p) => p.id === lot.locationId)?.name ?? null,
          status: expiryStatus(lot.expiresOn, today, warningDays),
        })),
        places,
        today,
        warningDays,
      };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly product = computed(() =>
    this.data.hasValue() ? this.data.value().product : null,
  );
  protected readonly heading = computed(() => this.product()?.name ?? $localize`Producto`);
  protected readonly locations = computed<SelectOption[]>(() => [
    { value: '', label: $localize`Sin ubicación` },
    ...(this.data.hasValue() ? this.data.value().places : [])
      .filter((p) => !p.archived || p.id === this.operation()?.lot?.locationId)
      .map((p) => ({ value: p.id, label: p.name })),
  ]);
  protected readonly dialogHeading = computed(() => {
    switch (this.operation()?.mode) {
      case 'consume':
        return $localize`Gastar`;
      case 'waste':
        return $localize`Tirar`;
      case 'adjust':
        return $localize`Ajustar la cantidad`;
      case 'details':
        return $localize`Cambiar ubicación o caducidad`;
      default:
        return $localize`Añadir existencias`;
    }
  });

  protected quantity(value: number): string {
    return formatQuantity(value, (this.product()?.displayUnit ?? 'unit') as UnitCode);
  }

  protected open(mode: StockMode, lot: Lot | null = null): void {
    this.saved.set(null);
    this.action.error.set(null);
    this.operation.set({ mode, lot, key: crypto.randomUUID() });
    // El diálogo se abre ya con sus campos para que el foco vaya al primero.
    afterNextRender(() => this.dialog().open(), { injector: this.injector });
  }

  protected close(): void {
    this.dialog().close();
  }

  protected async save(value: StockFormValue): Promise<void> {
    const operation = this.operation();
    if (!operation || !(await this.action.run(() => this.execute(operation, value)))) return;
    this.dialog().close();
    this.saved.set($localize`Guardado.`);
    this.data.reload();
  }

  private execute({ mode, lot, key }: Operation, value: StockFormValue): Promise<void> {
    const amount = { quantity: value.quantity ?? 0, unit: value.unit };
    if (mode === 'add') return this.stock.add(key, this.id, amount, value);
    if (mode === 'consume') return this.stock.consume(key, this.id, amount, value.includeExpired);
    if (!lot) return Promise.reject(new Error('Falta el lote'));
    if (mode === 'waste') return this.stock.waste(key, lot, amount, value.wasteReason);
    if (mode === 'adjust') return this.stock.adjust(key, lot.id, amount, value.note.trim());
    return this.stock.updateLot(lot.id, value.locationId, value.expiresOn);
  }
}
