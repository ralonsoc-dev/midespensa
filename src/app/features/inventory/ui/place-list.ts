import {
  Component,
  DOCUMENT,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LucideArrowDown, LucideArrowUp } from '@lucide/angular';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { Place } from '../domain/product';

/** Lista ordenable con nombre editable. Sirve para categorías y ubicaciones. */
@Component({
  selector: 'app-place-list',
  imports: [Button, Card, LucideArrowDown, LucideArrowUp],
  template: `
    <app-card>
      <h2 class="text-lg font-semibold">{{ heading() }}</h2>
      <ul class="mt-2 divide-y divide-border">
        @for (place of active(); track place.id; let first = $first; let last = $last) {
          <li class="flex flex-wrap items-center gap-2 py-2">
            @if (editing() === place.id) {
              <form
                class="flex min-w-0 flex-1 flex-wrap gap-2"
                (submit)="rename($event, place, name.value)"
              >
                <input
                  #name
                  class="min-h-11 min-w-0 flex-1 basis-40 rounded-xl border border-border bg-surface px-3"
                  maxlength="60"
                  autocomplete="off"
                  aria-label="Nombre"
                  i18n-aria-label
                  [id]="'edit-' + place.id"
                  [value]="place.name"
                />
                <button appButton type="submit" i18n>Guardar</button>
                <button appButton variant="secondary" type="button" (click)="stop(place.id)" i18n>
                  Cancelar
                </button>
              </form>
            } @else {
              <span class="min-w-0 flex-1 basis-40" [id]="'name-' + place.id">{{
                place.name
              }}</span>
              <button
                appButton
                variant="secondary"
                type="button"
                aria-label="Subir"
                i18n-aria-label
                [id]="'up-' + place.id"
                [attr.aria-describedby]="'name-' + place.id"
                [disabled]="first"
                (click)="move(place.id, -1)"
              >
                <svg lucideArrowUp class="size-5"></svg>
              </button>
              <button
                appButton
                variant="secondary"
                type="button"
                aria-label="Bajar"
                i18n-aria-label
                [id]="'down-' + place.id"
                [attr.aria-describedby]="'name-' + place.id"
                [disabled]="last"
                (click)="move(place.id, 1)"
              >
                <svg lucideArrowDown class="size-5"></svg>
              </button>
              <button
                appButton
                variant="secondary"
                type="button"
                [id]="'rename-' + place.id"
                [attr.aria-describedby]="'name-' + place.id"
                (click)="edit(place.id)"
                i18n
              >
                Renombrar
              </button>
              <button
                appButton
                variant="secondary"
                type="button"
                [attr.aria-describedby]="'name-' + place.id"
                (click)="archived.emit({ id: place.id, archived: true })"
                i18n
              >
                Archivar
              </button>
            }
          </li>
        }
      </ul>
      <form class="mt-3 flex flex-wrap items-end gap-3" (submit)="add($event, field)">
        <label class="flex min-w-0 flex-1 basis-40 flex-col gap-1.5">
          <span class="font-medium">{{ addLabel() }}</span>
          <input
            #field
            maxlength="60"
            autocomplete="off"
            class="min-h-11 w-full rounded-xl border border-border bg-surface px-3"
          />
        </label>
        <button appButton type="submit" i18n>Añadir</button>
      </form>
      @if (inactive().length) {
        <h3 class="mt-6 font-medium" i18n>Archivadas</h3>
        <ul class="divide-y divide-border">
          @for (place of inactive(); track place.id) {
            <li class="flex items-center justify-between gap-3 py-2 text-text-muted">
              <span [id]="'name-' + place.id">{{ place.name }}</span>
              <button
                appButton
                variant="secondary"
                type="button"
                [attr.aria-describedby]="'name-' + place.id"
                (click)="archived.emit({ id: place.id, archived: false })"
                i18n
              >
                Recuperar
              </button>
            </li>
          }
        </ul>
      }
    </app-card>
  `,
})
export class PlaceList {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  readonly heading = input.required<string>();
  readonly addLabel = input.required<string>();
  readonly places = input.required<readonly Place[]>();

  readonly added = output<string>();
  readonly renamed = output<{ id: string; name: string }>();
  readonly archived = output<{ id: string; archived: boolean }>();
  readonly reordered = output<string[]>();

  protected readonly editing = signal<string | null>(null);
  protected readonly active = computed(() => this.places().filter((p) => !p.archived));
  protected readonly inactive = computed(() => this.places().filter((p) => p.archived));

  protected add(event: Event, field: HTMLInputElement): void {
    event.preventDefault();
    const name = field.value.trim();
    if (!name) return;
    this.added.emit(name);
    field.value = '';
  }

  protected edit(id: string): void {
    this.editing.set(id);
    this.focus(`edit-${id}`);
  }

  protected stop(id: string): void {
    this.editing.set(null);
    this.focus(`rename-${id}`);
  }

  protected rename(event: Event, place: Place, value: string): void {
    event.preventDefault();
    const name = value.trim();
    if (name && name !== place.name) this.renamed.emit({ id: place.id, name });
    this.stop(place.id);
  }

  protected move(id: string, step: -1 | 1): void {
    const ids = this.active().map((p) => p.id);
    const from = ids.indexOf(id);
    const to = from + step;
    ids.splice(from, 1);
    ids.splice(to, 0, id);
    this.reordered.emit(ids);
    // Al llegar a un extremo, ese botón se desactiva y el foco pasa al contrario.
    const atEdge = to === 0 || to === ids.length - 1;
    this.focus(`${(step === -1) !== atEdge ? 'up' : 'down'}-${id}`);
  }

  private focus(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
