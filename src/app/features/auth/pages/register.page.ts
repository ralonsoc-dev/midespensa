import { Component, inject, signal } from '@angular/core';
import {
  FormField,
  email,
  form,
  maxLength,
  minLength,
  required,
  submit,
} from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { AuthRepository } from '@core/auth/data/auth.repository';
import { Action } from '@core/errors/action';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';
import { MIN_PASSWORD_LENGTH } from '../domain/password';

@Component({
  selector: 'app-register-page',
  imports: [Alert, Button, FormField, RouterLink, TextField],
  template: `
    @if (sentTo(); as address) {
      <h1 class="text-2xl font-semibold" i18n>Revisa tu correo</h1>
      <p class="mt-3" i18n>
        Si <strong>{{ address }}</strong> no tenía cuenta, recibirás un enlace para confirmarla.
        Mira también en la carpeta de correo no deseado.
      </p>
    } @else {
      <h1 class="text-2xl font-semibold" i18n>Crear una cuenta</h1>
      <form class="mt-6 flex flex-col gap-4" novalidate (submit)="save($event)">
        <app-text-field
          [formField]="form.name"
          label="Nombre"
          i18n-label
          hint="Lo verán las personas de tu hogar."
          i18n-hint
          autocomplete="name"
        />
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
          hint="Al menos 10 caracteres."
          i18n-hint
          type="password"
          autocomplete="new-password"
        />
        <app-alert [message]="action.error()" />
        <button appButton type="submit" [disabled]="action.busy()" i18n>Crear cuenta</button>
      </form>
    }
    <p class="mt-6 text-center">
      <a routerLink="/acceso" class="font-medium text-primary underline underline-offset-4" i18n
        >Ya tengo cuenta</a
      >
    </p>
  `,
})
export class RegisterPage {
  private readonly auth = inject(AuthRepository);
  protected readonly action = new Action();
  protected readonly sentTo = signal<string | null>(null);
  protected readonly form = form(signal({ name: '', email: '', password: '' }), (path) => {
    required(path.name, { message: $localize`Escribe tu nombre.` });
    maxLength(path.name, 60, { message: $localize`Usa 60 caracteres como máximo.` });
    required(path.email, { message: $localize`Escribe tu correo.` });
    email(path.email, { message: $localize`Ese correo no parece válido.` });
    required(path.password, { message: $localize`Escribe una contraseña.` });
    minLength(path.password, MIN_PASSWORD_LENGTH, {
      message: $localize`Usa al menos 10 caracteres.`,
    });
  });

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const { name, email: address, password } = this.form().value();
      if (await this.action.run(() => this.auth.signUp(address.trim(), password, name.trim()))) {
        this.sentTo.set(address.trim());
      }
    });
  }
}
