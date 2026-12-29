import { DatePipe, DOCUMENT } from '@angular/common';
import { Component, computed, inject, linkedSignal, resource, signal } from '@angular/core';
import {
  FormField,
  email,
  form,
  max,
  maxLength,
  min,
  required,
  submit,
} from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { Action } from '@core/errors/action';
import { errorMessage } from '@core/errors/app-error';
import { HouseholdContext } from '@core/household/household-context';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { Card } from '@shared/ui/card';
import { ConfirmDialog } from '@shared/ui/confirm-dialog';
import { ErrorState } from '@shared/ui/error-state';
import { LoadingState } from '@shared/ui/loading-state';
import { PageHeader } from '@shared/ui/page-header';
import { TextField } from '@shared/ui/text-field';
import { HouseholdsRepository, Member } from '../data/households.repository';

@Component({
  selector: 'app-household-page',
  imports: [
    Alert,
    Button,
    Card,
    ConfirmDialog,
    DatePipe,
    ErrorState,
    FormField,
    LoadingState,
    PageHeader,
    RouterLink,
    TextField,
  ],
  templateUrl: './household.page.html',
})
export class HouseholdPage {
  private readonly repository = inject(HouseholdsRepository);
  private readonly router = inject(Router);
  private readonly origin = inject(DOCUMENT).location.origin;
  protected readonly auth = inject(AuthService);
  protected readonly context = inject(HouseholdContext);

  protected readonly settings = new Action();
  protected readonly membership = new Action();
  protected readonly removal = new Action();
  protected readonly inviting = new Action();
  protected readonly leaving = new Action();

  protected readonly saved = signal(false);
  protected readonly inviteLink = signal<string | null>(null);
  protected readonly copied = signal(false);
  protected readonly removing = signal<Member | null>(null);

  private readonly householdId = computed(() => this.context.active()?.id);
  protected readonly people = resource({
    params: () => {
      const id = this.householdId();
      return id ? { id, owner: this.context.isOwner() } : undefined;
    },
    loader: async ({ params }) => {
      const [members, invitations] = await Promise.all([
        this.repository.members(params.id),
        params.owner ? this.repository.invitations(params.id) : [],
      ]);
      return { members, invitations };
    },
  });
  protected readonly peopleError = computed(() => {
    const error = this.people.error();
    return error ? errorMessage(error) : null;
  });

  /** Recargar el hogar sin cambios no borra lo que se está escribiendo. */
  private readonly savedSettings = computed(
    () => {
      const active = this.context.active();
      return { id: active?.id, name: active?.name ?? '', days: active?.expiryWarningDays ?? 3 };
    },
    { equal: (a, b) => a.id === b.id && a.name === b.name && a.days === b.days },
  );
  protected readonly settingsForm = form(
    linkedSignal(() => ({ name: this.savedSettings().name, days: this.savedSettings().days })),
    (path) => {
      required(path.name, { message: $localize`Escribe un nombre.` });
      maxLength(path.name, 60, { message: $localize`Usa 60 caracteres como máximo.` });
      min(path.days, 0);
      max(path.days, 60);
    },
  );
  protected readonly inviteForm = form(signal({ email: '' }), (path) => {
    email(path.email, { message: $localize`Ese correo no parece válido.` });
  });

  protected async saveSettings(event: Event): Promise<void> {
    event.preventDefault();
    this.saved.set(false);
    await submit(this.settingsForm, async () => {
      const id = this.householdId();
      if (!id) return;
      const { name, days } = this.settingsForm().value();
      this.saved.set(
        await this.settings.run(async () => {
          await this.repository.update(id, name.trim(), days);
          await this.context.reload();
        }),
      );
    });
  }

  protected async invite(event: Event): Promise<void> {
    event.preventDefault();
    await submit(this.inviteForm, async () => {
      const id = this.householdId();
      if (!id) return;
      await this.inviting.run(async () => {
        const token = await this.repository.invite(id, this.inviteForm().value().email.trim());
        this.copied.set(false);
        this.inviteLink.set(`${this.origin}/invitacion#${token}`);
        this.inviteForm.email().value.set('');
        this.people.reload();
      });
    });
  }

  protected async copyLink(link: string): Promise<void> {
    await this.inviting.run(() => navigator.clipboard.writeText(link));
    this.copied.set(!this.inviting.error());
  }

  protected async revoke(id: string): Promise<void> {
    await this.inviting.run(() => this.repository.revokeInvitation(id));
    this.inviteLink.set(null);
    this.people.reload();
  }

  protected async toggleRole(member: Member): Promise<void> {
    const id = this.householdId();
    if (!id) return;
    const role = member.role === 'owner' ? 'member' : 'owner';
    await this.membership.run(() => this.repository.changeRole(id, member.userId, role));
    this.people.reload();
    // Quien renuncia a ser propietario deja de ver las opciones de gestión.
    if (member.userId === this.auth.user()?.id) await this.context.reload();
  }

  protected askRemove(member: Member, dialog: ConfirmDialog): void {
    this.removing.set(member);
    this.removal.error.set(null);
    dialog.open();
  }

  protected async remove(dialog: ConfirmDialog): Promise<void> {
    const id = this.householdId();
    const member = this.removing();
    if (!id || !member) return;
    if (await this.removal.run(() => this.repository.removeMember(id, member.userId))) {
      dialog.close();
    }
    this.people.reload();
  }

  protected async exit(kind: 'leave' | 'delete', dialog: ConfirmDialog): Promise<void> {
    const id = this.householdId();
    if (!id) return;
    const done = await this.leaving.run(async () => {
      await this.repository[kind](id);
      dialog.close();
      await this.context.reload();
    });
    if (done) await this.router.navigateByUrl(this.context.active() ? '/inicio' : '/bienvenida');
  }
}
