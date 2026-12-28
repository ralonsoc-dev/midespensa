import { Component, inject, linkedSignal, signal } from '@angular/core';
import { FormField, form, maxLength, required, submit } from '@angular/forms/signals';
import { AuthService } from '@core/auth/auth.service';
import { Action } from '@core/errors/action';
import { HouseholdContext } from '@core/household/household-context';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { ConfirmDialog } from '@shared/ui/confirm-dialog';
import { PageHeader } from '@shared/ui/page-header';
import { TextField } from '@shared/ui/text-field';
import { HouseholdsRepository } from '../data/households.repository';

@Component({
  selector: 'app-account-page',
  imports: [Alert, Button, Card, ConfirmDialog, FormField, PageHeader, TextField],
  template: `
    <app-page-header heading="Cuenta" i18n-heading />
    <div class="flex flex-col gap-6">
      <app-card>
        <form class="flex flex-col gap-4" novalidate (submit)="save($event)">
          <p class="text-text-muted">{{ auth.user()?.email }}</p>
          <app-text-field
            [formField]="form.name"
            label="Nombre"
            i18n-label
            hint="Lo verán las personas de tu hogar."
            i18n-hint
            autocomplete="name"
          />
          <app-alert [message]="action.error()" />
          @if (saved()) {
            <app-alert kind="success" message="Cambios guardados." i18n-message />
          }
          <button appButton class="self-start" type="submit" [disabled]="action.busy()" i18n>
            Guardar
          </button>
        </form>
      </app-card>
      <app-card>
        <h2 class="text-lg font-semibold" i18n>Eliminar cuenta</h2>
        <p class="mt-1 text-text-muted" i18n>
          Se borrarán tu perfil y tus preferencias. Los datos compartidos del hogar se conservan.
        </p>
        <button
          appButton
          class="mt-4"
          variant="danger"
          type="button"
          (click)="deleteDialog.open()"
          i18n
        >
          Eliminar mi cuenta
        </button>
      </app-card>
    </div>
    <app-confirm-dialog
      #deleteDialog
      heading="Eliminar cuenta"
      i18n-heading
      message="No se puede deshacer."
      i18n-message
      confirmLabel="Eliminar"
      i18n-confirmLabel
      [requiredText]="auth.user()?.email ?? ''"
      [busy]="deletion.busy()"
      [error]="deletion.error()"
      (confirmed)="deleteAccount()"
    />
  `,
})
export class AccountPage {
  private readonly repository = inject(HouseholdsRepository);
  private readonly context = inject(HouseholdContext);
  protected readonly auth = inject(AuthService);
  protected readonly action = new Action();
  protected readonly deletion = new Action();
  protected readonly saved = signal(false);
  protected readonly form = form(
    linkedSignal(() => ({ name: this.context.displayName() })),
    (path) => {
      required(path.name, { message: $localize`Escribe tu nombre.` });
      maxLength(path.name, 60, { message: $localize`Usa 60 caracteres como máximo.` });
    },
  );

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    this.saved.set(false);
    await submit(this.form, async () => {
      const userId = this.auth.user()?.id;
      if (!userId) return;
      this.saved.set(
        await this.action.run(async () => {
          await this.repository.updateDisplayName(userId, this.form().value().name.trim());
          await this.context.reload();
        }),
      );
    });
  }

  protected async deleteAccount(): Promise<void> {
    await this.deletion.run(() => this.auth.deleteAccount());
  }
}
