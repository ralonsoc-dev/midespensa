import { Component, inject, signal } from '@angular/core';
import { FormField, email, form, required, submit } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { AuthRepository } from '@core/auth/data/auth.repository';
import { Action } from '@core/errors/action';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';

@Component({
  selector: 'app-forgot-password-page',
  imports: [Alert, Button, FormField, RouterLink, TextField],
  template: `
    @if (sentTo(); as address) {
      <h1 class="text-2xl font-semibold" i18n>Revisa tu correo</h1>
      <p class="mt-3" i18n>
        Si <strong>{{ address }}</strong> tiene cuenta, recibirás un enlace para cambiar la
        contraseña.
      </p>
    } @else {
      <h1 class="text-2xl font-semibold" i18n>Recuperar el acceso</h1>
      <p class="mt-2 text-text-muted" i18n>Te enviaremos un enlace para elegir otra contraseña.</p>
      <form class="mt-6 flex flex-col gap-4" novalidate (submit)="save($event)">
        <app-text-field
          [formField]="form.email"
          label="Correo electrónico"
          i18n-label
          type="email"
          autocomplete="username"
        />
        <app-alert [message]="action.error()" />
        <button appButton type="submit" [disabled]="action.busy()" i18n>Enviar enlace</button>
      </form>
    }
    <p class="mt-6 text-center">
      <a routerLink="/acceso" class="font-medium text-primary underline underline-offset-4" i18n
        >Volver</a
      >
    </p>
  `,
})
export class ForgotPasswordPage {
  private readonly auth = inject(AuthRepository);
  protected readonly action = new Action();
  protected readonly sentTo = signal<string | null>(null);
  protected readonly form = form(signal({ email: '' }), (path) => {
    required(path.email, { message: $localize`Escribe tu correo.` });
    email(path.email, { message: $localize`Ese correo no parece válido.` });
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const address = this.form().value().email.trim();
      if (await this.action.run(() => this.auth.requestPasswordReset(address))) {
        this.sentTo.set(address);
      }
    });
  }
}
