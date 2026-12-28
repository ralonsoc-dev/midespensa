import { Component, DOCUMENT, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthRepository } from '@core/auth/data/auth.repository';
import { Action } from '@core/errors/action';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';

/**
 * Destino de los enlaces de los correos. Exige pulsar un botón porque algunos servicios de correo
 * abren los enlaces para analizarlos y gastarían el código, que es de un solo uso.
 */
@Component({
  selector: 'app-confirm-page',
  imports: [Alert, Button, RouterLink],
  template: `
    <h1 class="text-2xl font-semibold">{{ heading }}</h1>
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
  private readonly params = new URLSearchParams(inject(ActivatedRoute).snapshot.fragment ?? '');
  private readonly recovery = this.params.get('type') === 'recovery';
  protected readonly tokenHash = this.params.get('token_hash');
  protected readonly action = new Action();
  protected readonly heading = this.recovery
    ? $localize`Cambiar la contraseña`
    : $localize`Confirmar la cuenta`;

  protected async confirm(): Promise<void> {
    const token = this.tokenHash;
    if (!token) return;
    const type = this.recovery ? 'recovery' : 'email';
    if (await this.action.run(() => this.auth.verify(token, type))) {
      // Carga completa: descarta los datos en memoria si había otra cuenta abierta.
      this.location.replace(this.recovery ? '/nueva-contrasena' : '/inicio');
    }
  }
}
