import { Component, inject, signal } from '@angular/core';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { AuthRepository } from '@core/auth/data/auth.repository';
import { Action } from '@core/errors/action';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';

@Component({
  selector: 'app-login-page',
  imports: [Alert, Button, FormField, RouterLink, TextField],
  template: `
    <h1 class="text-2xl font-semibold" i18n>Entrar</h1>
    <form class="mt-6 flex flex-col gap-4" novalidate (submit)="save($event)">
      <app-text-field
        [formField]="form.email"
        label="Correo electrónico"
        i18n-label
        type="email"
        autocomplete="username"
      />
      <app-text-field
        [formField]="form.password"
        label="Contraseña"
        i18n-label
        type="password"
        autocomplete="current-password"
      />
      <app-alert [message]="action.error()" />
      <button appButton type="submit" [disabled]="action.busy()" i18n>Entrar</button>
    </form>
    <div class="mt-6 flex flex-col gap-3 text-center">
      <a routerLink="/recuperar" class="font-medium text-primary underline underline-offset-4" i18n
        >He olvidado mi contraseña</a
      >
      <a routerLink="/registro" class="font-medium text-primary underline underline-offset-4" i18n
        >Crear una cuenta</a
      >
    </div>
  `,
})
export class LoginPage {
  private readonly auth = inject(AuthRepository);
  private readonly router = inject(Router);
  protected readonly action = new Action();
  protected readonly form = form(signal({ email: '', password: '' }), (path) => {
    required(path.email, { message: $localize`Escribe tu correo.` });
    required(path.password, { message: $localize`Escribe tu contraseña.` });
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const { email, password } = this.form().value();
      if (await this.action.run(() => this.auth.signIn(email.trim(), password))) {
        await this.router.navigateByUrl('/inicio');
      }
    });
  }
}
