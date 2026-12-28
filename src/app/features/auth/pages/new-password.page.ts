import { Component, inject, signal } from '@angular/core';
import { FormField, form, minLength, required, submit } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { AuthRepository } from '@core/auth/data/auth.repository';
import { Action } from '@core/errors/action';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';
import { MIN_PASSWORD_LENGTH } from '../domain/password';

@Component({
  selector: 'app-new-password-page',
  imports: [Alert, Button, FormField, TextField],
  template: `
    <h1 class="text-2xl font-semibold" i18n>Elige una contraseña nueva</h1>
    <form class="mt-6 flex flex-col gap-4" novalidate (submit)="save($event)">
      <app-text-field
        [formField]="form.password"
        label="Contraseña nueva"
        i18n-label
        hint="Al menos 10 caracteres."
        i18n-hint
        type="password"
        autocomplete="new-password"
      />
      <app-alert [message]="action.error()" />
      <button appButton type="submit" [disabled]="action.busy()" i18n>Guardar contraseña</button>
    </form>
  `,
})
export class NewPasswordPage {
  private readonly auth = inject(AuthRepository);
  private readonly router = inject(Router);
  protected readonly action = new Action();
  protected readonly form = form(signal({ password: '' }), (path) => {
    required(path.password, { message: $localize`Escribe una contraseña.` });
    minLength(path.password, MIN_PASSWORD_LENGTH, {
      message: $localize`Usa al menos 10 caracteres.`,
    });
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const { password } = this.form().value();
      if (await this.action.run(() => this.auth.updatePassword(password))) {
        await this.router.navigateByUrl('/inicio');
      }
    });
  }
}
