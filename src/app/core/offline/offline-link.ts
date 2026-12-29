import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OfflineListStore } from './data/offline-list.store';

/** Lleva a la copia guardada, si hay alguna. */
@Component({
  selector: 'app-offline-link',
  imports: [RouterLink],
  template: `
    @if (available) {
      <a
        class="inline-flex min-h-11 items-center underline underline-offset-4"
        routerLink="/sin-conexion"
        i18n
        >Ver la última lista guardada</a
      >
    }
  `,
})
export class OfflineLink {
  protected readonly available = inject(OfflineListStore).get() !== null;
}
