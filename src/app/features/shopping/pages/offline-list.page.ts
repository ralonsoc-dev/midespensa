import { DOCUMENT, Component, inject, signal } from '@angular/core';
import { Connection } from '@core/offline/connection';
import { OfflineListStore } from '@core/offline/data/offline-list.store';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';

const moment = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' });

/** RF-607: la última lista abierta, solo para leer. No necesita servidor ni sesión renovada. */
@Component({
  selector: 'app-offline-list-page',
  imports: [Alert, Button],
  template: `
    @if (list; as list) {
      <h1 class="text-2xl font-semibold break-words">{{ list.name }}</h1>
      <p role="status" class="mt-3 rounded-xl bg-primary-soft px-4 py-3">
        @if (connection.offline()) {
          <ng-container i18n>Sin conexión.</ng-container>
          {{ ' ' }}
        }
        <ng-container i18n
          >Copia del {{ savedAt(list.savedAt) }}. Puedes leerla, pero no cambiarla.</ng-container
        >
      </p>
      @for (group of list.groups; track $index) {
        <section class="mt-5" [attr.aria-labelledby]="'offline-' + $index">
          <h2 class="font-semibold" [id]="'offline-' + $index">{{ group.name }}</h2>
          <ul class="divide-y divide-border">
            @for (item of group.items; track $index) {
              <li class="py-2">
                <span class="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span
                    class="break-words"
                    [class]="item.checked ? 'text-text-muted line-through' : 'font-medium'"
                    >{{ item.name }}</span
                  >
                  <span class="text-text-muted">
                    @if (item.checked) {
                      <ng-container i18n>En el carro</ng-container>
                      @if (item.amount) {
                        ·
                      }
                    }
                    {{ item.amount }}
                  </span>
                </span>
                @if (item.reason) {
                  <span class="block text-sm text-text-muted" i18n>Para: {{ item.reason }}</span>
                }
              </li>
            }
          </ul>
        </section>
      } @empty {
        <p class="mt-5 text-text-muted" i18n>No quedaba nada por comprar.</p>
      }
    } @else {
      <h1 class="text-2xl font-semibold" i18n>Sin conexión</h1>
      <p class="mt-3 text-text-muted" i18n>No hay ninguna lista guardada en este dispositivo.</p>
    }
    <app-alert class="mt-5" [message]="error()" />
    <button appButton class="mt-5 w-full" type="button" (click)="retry()" i18n>
      Volver a conectar
    </button>
  `,
})
export class OfflineListPage {
  private readonly document = inject(DOCUMENT);
  protected readonly connection = inject(Connection);
  protected readonly list = inject(OfflineListStore).get();
  protected readonly error = signal<string | null>(null);

  protected savedAt(date: string): string {
    return moment.format(new Date(date));
  }

  /** Recarga entera: la sesión puede haberse quedado a medias al arrancar sin red. */
  protected retry(): void {
    if (this.connection.offline()) {
      this.error.set($localize`Todavía no hay conexión.`);
      return;
    }
    this.document.location.assign(this.list ? `/compra/${this.list.listId}` : '/inicio');
  }
}
