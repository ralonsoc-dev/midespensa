import { Component, DOCUMENT, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthRepository } from '@core/auth/data/auth.repository';
import { Action } from '@core/errors/action';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';

/**
 * Destino del enlace para cambiar la contraseña. Exige pulsar un botón porque algunos servicios de correo
 * abren los enlaces para analizarlos y gastarían el código, que es de un solo uso.
 */
@Component({
  selector: 'app-confirm-page',
  imports: [Alert, Button, RouterLink],
  template: `
    <h1 class="text-2xl font-semibold" i18n>Cambiar la contraseña</h1>
    @if (tokenHash) {
      <div class="mt-6 flex flex-col gap-4">
        <app-alert [message]="action.error()" />
        <button appButton type="button" [disabled]="action.busy()" (click)="confirm()" i18n>
          Continuar
        </button>
      </div>
    } @else {
      <p class="mt-3" i18n>El enlace está incompleto. Ábrelo de nuevo desde el correo.</p>
    }
    <p class="mt-6 text-center">
      <a routerLink="/acceso" class="font-medium text-primary underline underline-offset-4" i18n
        >Ir al acceso</a
      >
    </p>
  `,
})
export class ConfirmPage {
  private readonly auth = inject(AuthRepository);
  private readonly location = inject(DOCUMENT).location;
  protected readonly tokenHash = new URLSearchParams(
    inject(ActivatedRoute).snapshot.fragment ?? '',
  ).get('token_hash');
  protected readonly action = new Action();

  protected async confirm(): Promise<void> {
    const token = this.tokenHash;
    if (token && (await this.action.run(() => this.auth.verifyRecovery(token)))) {
      // Carga completa: descarta los datos en memoria si había otra cuenta abierta.
      this.location.replace('/nueva-contrasena');
    }
  }
}
