import { Component, inject, signal } from '@angular/core';
import { FormField, form, maxLength, required, submit } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { Action } from '@core/errors/action';
import { HouseholdContext } from '@core/household/household-context';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';
import { HouseholdsRepository } from '../data/households.repository';

@Component({
  selector: 'app-new-household-page',
  imports: [Alert, Button, FormField, RouterLink, TextField],
  template: `
    <h1 class="text-2xl font-semibold" i18n>Crea tu hogar</h1>
    <p class="mt-2 text-text-muted" i18n>
      Compartirás la despensa, el menú y la compra con quien invites. Si ya te han invitado, abre el
      enlace que te enviaron.
    </p>
    <form class="mt-6 flex flex-col gap-4" novalidate (submit)="save($event)">
      <app-text-field
        [formField]="form.name"
        label="Nombre del hogar"
        i18n-label
        hint="Por ejemplo, Casa."
        i18n-hint
      />
      <app-alert [message]="action.error()" />
      <button appButton type="submit" [disabled]="action.busy()" i18n>Crear hogar</button>
    </form>
    @if (context.active()) {
      <p class="mt-6 text-center">
        <a
          routerLink="/ajustes/hogar"
          class="font-medium text-primary underline underline-offset-4"
          i18n
          >Cancelar</a
        >
      </p>
    }
  `,
})
export class NewHouseholdPage {
  private readonly repository = inject(HouseholdsRepository);
  private readonly router = inject(Router);
  protected readonly context = inject(HouseholdContext);
  protected readonly action = new Action();
  protected readonly form = form(signal({ name: '' }), (path) => {
    required(path.name, { message: $localize`Escribe un nombre.` });
    maxLength(path.name, 60, { message: $localize`Usa 60 caracteres como máximo.` });
  });

  constructor() {
    // Al abrir la página directamente nadie ha cargado aún los hogares.
    void this.context.load();
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.form, async () => {
      const created = await this.action.run(async () => {
        await this.repository.create(this.form().value().name.trim());
        await this.context.reload();
      });
      if (created) await this.router.navigateByUrl('/inicio');
    });
  }
}
