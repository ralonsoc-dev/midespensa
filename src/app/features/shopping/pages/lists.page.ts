import {
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LucideShoppingCart } from '@lucide/angular';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { liveResource } from '@core/household/live-resource';
import { OfflineLink } from '@core/offline/offline-link';
import { formatShortDay, todayIn } from '@shared/domain/dates';
import { Button } from '@shared/ui/button';
import { Dialog } from '@shared/ui/dialog';
import { EmptyState } from '@shared/ui/empty-state';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { ShoppingRepository } from '../data/shopping.repository';
import { GenerateOptions, defaultOptions } from '../domain/shopping-list';
import { GenerateForm } from '../ui/generate-form';
import { ListForm } from '../ui/list-form';

/** RF-601: las listas del hogar. */
@Component({
  selector: 'app-lists-page',
  imports: [
    Button,
    Dialog,
    EmptyState,
    ErrorState,
    GenerateForm,
    ListForm,
    LoadingState,
    OfflineLink,
    PageHeader,
    RouterLink,
  ],
  template: `
    <app-page-header heading="Lista de la compra" i18n-heading>
      <div class="flex flex-wrap gap-3">
        <a appButton variant="secondary" routerLink="compras" i18n>Compras hechas</a>
        <button appButton variant="secondary" type="button" (click)="open('manual')" i18n>
          Lista en blanco
        </button>
        <button appButton type="button" (click)="open('menu')" i18n>Crear desde el menú</button>
      </div>
    </app-page-header>

    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="data.reload()" />
      <app-offline-link class="mt-4 block text-center text-primary" />
    } @else if (!data.hasValue()) {
      <app-loading-state />
    } @else if (!data.value().length) {
      <app-empty-state
        [icon]="icon"
        heading="Compra solo lo que falta"
        i18n-heading
        message="Crea una lista desde tu menú o empieza una en blanco. La veréis todos en directo."
        i18n-message
      />
    } @else {
      @if (hasArchived()) {
        <label class="mb-4 flex min-h-11 items-center gap-3">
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
      <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        @for (list of visible(); track list.id) {
          <li>
            <a
              [routerLink]="list.id"
              class="flex h-full flex-col gap-1 rounded-2xl border border-border bg-surface p-5 hover:border-primary"
            >
              <span class="font-medium break-words">{{ list.name }}</span>
              @if (list.generated; as period) {
                <span class="text-sm text-text-muted" i18n
                  >Menú del {{ day(period.from) }} al {{ day(period.to) }}</span
                >
              }
              <span class="text-sm text-text-muted">
                @if (list.total) {
                  <ng-container i18n
                    >{{ list.checked }} de {{ list.total }} en el carro</ng-container
                  >
                } @else {
                  <ng-container i18n>Vacía</ng-container>
                }
              </span>
            </a>
          </li>
        } @empty {
          <li class="text-text-muted" i18n>No hay listas en uso.</li>
        }
      </ul>
    }

    <app-dialog [heading]="heading()" (closed)="mode.set(null)">
      @if (mode() === 'manual') {
        <app-list-form
          [busy]="action.busy()"
          [error]="action.error()"
          (submitted)="create($event)"
          (closed)="close()"
        />
      } @else if (mode() === 'menu') {
        <app-generate-form
          [initial]="initial()"
          [today]="today()"
          [busy]="action.busy()"
          [error]="action.error()"
          (submitted)="generate($event)"
          (closed)="close()"
        />
      }
    </app-dialog>
  `,
})
export class ListsPage {
  private readonly repository = inject(ShoppingRepository);
  private readonly context = inject(HouseholdContext);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required(Dialog);
  /** Se fija al abrir para que reintentar no cree dos listas. */
  private newId = '';

  protected readonly icon = LucideShoppingCart;
  protected readonly day = formatShortDay;
  protected readonly action = new Action();
  protected readonly mode = signal<'manual' | 'menu' | null>(null);
  protected readonly archived = signal(false);
  protected readonly today = computed(() =>
    todayIn(this.context.active()?.timezone ?? 'Europe/Madrid'),
  );
  protected readonly initial = computed(() => defaultOptions(null, this.today()));
  protected readonly heading = computed(() =>
    this.mode() === 'menu' ? $localize`Crear desde el menú` : $localize`Lista en blanco`,
  );

  private readonly live = liveResource({
    tables: ['shopping_lists', 'shopping_list_items'],
    params: () => this.context.active()?.id,
    loader: (householdId) => this.repository.lists(householdId),
  });
  protected readonly data = this.live.data;
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });
  protected readonly hasArchived = computed(
    () => this.data.hasValue() && this.data.value().some((list) => list.archived),
  );
  protected readonly visible = computed(() =>
    (this.data.hasValue() ? this.data.value() : []).filter(
      (list) => list.archived === (this.archived() && this.hasArchived()),
    ),
  );

  protected open(mode: 'manual' | 'menu'): void {
    this.newId = crypto.randomUUID();
    this.action.error.set(null);
    this.mode.set(mode);
    afterNextRender(() => this.dialog().open(), { injector: this.injector });
  }

  protected close(): void {
    this.dialog().close();
  }

  protected create(name: string): Promise<void> {
    return this.finish((householdId) => this.repository.create(householdId, this.newId, name));
  }

  protected generate(options: GenerateOptions): Promise<void> {
    const name = $localize`Compra del ${formatShortDay(options.from)} al ${formatShortDay(options.to)}`;
    return this.finish((householdId) =>
      this.repository.generate(householdId, this.newId, name, options),
    );
  }

  private async finish(task: (householdId: string) => Promise<void>): Promise<void> {
    const householdId = this.context.active()?.id;
    if (!householdId || !(await this.action.run(() => task(householdId)))) return;
    this.close();
    await this.router.navigate(['/compra', this.newId]);
  }
}
