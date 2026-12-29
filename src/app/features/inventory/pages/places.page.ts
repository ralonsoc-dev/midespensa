import { Component, computed, inject, resource } from '@angular/core';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { Alert } from '@shared/ui/alert';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { CatalogRepository, PlaceKind } from '../data/catalog.repository';
import { Place } from '../domain/product';
import { PlaceList } from '../ui/place-list';

@Component({
  selector: 'app-places-page',
  imports: [Alert, ErrorState, LoadingState, PageHeader, PlaceList],
  template: `
    <app-page-header heading="Categorías y ubicaciones" i18n-heading />
    <p class="mb-6 text-text-muted" i18n>
      El orden de las categorías será el de la lista de la compra: ponlas como en tu supermercado.
    </p>
    @if (loadError(); as message) {
      <app-error-state [message]="message" (retry)="data.reload()" />
    } @else if (data.hasValue()) {
      <div class="flex flex-col gap-6">
        <app-alert [message]="action.error()" />
        @for (list of lists; track list.kind) {
          <app-place-list
            [heading]="list.heading"
            [addLabel]="list.add"
            [places]="data.value()[list.kind]"
            (added)="add(list.kind, $event)"
            (renamed)="rename(list.kind, $event.id, $event.name)"
            (archived)="archive(list.kind, $event.id, $event.archived)"
            (reordered)="reorder(list.kind, $event)"
          />
        }
      </div>
    } @else {
      <app-loading-state />
    }
  `,
})
export class PlacesPage {
  private readonly repository = inject(CatalogRepository);
  private readonly context = inject(HouseholdContext);
  private queue: Promise<unknown> = Promise.resolve();
  protected readonly action = new Action();
  protected readonly lists: readonly { kind: PlaceKind; heading: string; add: string }[] = [
    { kind: 'categories', heading: $localize`Categorías`, add: $localize`Nueva categoría` },
    { kind: 'locations', heading: $localize`Ubicaciones`, add: $localize`Nueva ubicación` },
  ];

  protected readonly data = resource({
    params: () => this.context.active()?.id,
    loader: async ({ params: id }): Promise<Record<PlaceKind, Place[]>> => {
      const [categories, locations] = await Promise.all([
        this.repository.places(id, 'categories'),
        this.repository.places(id, 'locations'),
      ]);
      return { categories, locations };
    },
  });
  protected readonly loadError = computed(() => {
    const error = this.data.error();
    return error ? errorMessage(error) : null;
  });

  protected add(kind: PlaceKind, name: string): void {
    this.change(kind, (id) =>
      this.repository.addPlace(id, kind, name, (this.data.value()?.[kind].length ?? 0) + 1),
    );
  }

  protected rename(kind: PlaceKind, id: string, name: string): void {
    this.change(kind, () => this.repository.renamePlace(kind, id, name));
  }

  protected archive(kind: PlaceKind, id: string, archived: boolean): void {
    this.change(kind, () => this.repository.archivePlace(kind, id, archived));
  }

  protected reorder(kind: PlaceKind, ids: string[]): void {
    // Se mueve al instante para poder pulsar varias veces seguidas.
    this.data.update((data) => {
      if (!data) return data;
      const position = (p: Place) => (ids.indexOf(p.id) + ids.length + 1) % (ids.length + 1);
      return { ...data, [kind]: [...data[kind]].sort((a, b) => position(a) - position(b)) };
    });
    this.change(kind, () => this.repository.reorderPlaces(kind, ids));
  }

  /** Guarda los cambios en orden y, al terminar el último, muestra lo que ha quedado guardado. */
  private change(kind: PlaceKind, task: (householdId: string) => Promise<void>): void {
    const householdId = this.context.active()?.id;
    if (!householdId) return;
    const current = this.queue.then(async () => {
      await this.action.run(() => task(householdId));
      if (this.queue !== current) return;
      try {
        const places = await this.repository.places(householdId, kind);
        if (this.queue === current) this.data.update((data) => data && { ...data, [kind]: places });
      } catch (error) {
        this.action.error.set(errorMessage(error));
      }
    });
    this.queue = current;
  }
}
