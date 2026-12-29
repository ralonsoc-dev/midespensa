import { Component, inject, signal } from '@angular/core';
import { FormField, form, maxLength, required, submit, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { Action } from '@core/errors/action';
import { HouseholdContext } from '@core/household/household-context';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { TextField } from '@shared/ui/text-field';
import { HouseholdsRepository } from '../data/households.repository';
import { invitationToken } from '../domain/invitation-link';

@Component({
  selector: 'app-new-household-page',
  imports: [Alert, Button, FormField, RouterLink, TextField],
  template: `
    <h1 class="text-2xl font-semibold" i18n>Crea tu hogar</h1>
    <p class="mt-2 text-text-muted" i18n>
      Será un hogar nuevo, aunque otro se llame igual. Después podrás invitar a más personas.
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
    <section class="mt-8 border-t border-border pt-6">
      <h2 class="text-lg font-semibold" i18n>Tengo una invitación</h2>
      <p class="mt-1 text-text-muted" i18n>
        Para entrar en un hogar que ya existe, pega el enlace que te han enviado.
      </p>
      <form class="mt-4 flex flex-col gap-4" novalidate (submit)="openInvitation($event)">
        <app-text-field [formField]="invitationForm.link" label="Enlace de invitación" i18n-label />
        <button appButton variant="secondary" type="submit" i18n>Ver invitación</button>
      </form>
    </section>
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

  protected readonly invitationForm = form(signal({ link: '' }), (path) => {
    validate(path.link, ({ value }) =>
      invitationToken(value())
        ? undefined
        : {
            kind: 'invitation',
            message: $localize`Pega el enlace completo, tal como te lo enviaron.`,
          },
    );
  });

  constructor() {
    // Al abrir la página directamente nadie ha cargado aún los hogares.
    void this.context.load();
  }

  protected async openInvitation(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.invitationForm, async () => {
      const fragment = invitationToken(this.invitationForm().value().link);
      if (fragment) await this.router.navigate(['/invitacion'], { fragment });
    });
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
