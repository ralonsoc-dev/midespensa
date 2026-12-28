import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/auth/auth.service';
import { Action } from '@core/errors/action';
import { HouseholdContext } from '@core/household/household-context';
import { PendingInvitation } from '@core/household/pending-invitation';
import { Alert } from '@shared/ui/alert';
import { Button } from '@shared/ui/button';
import { LoadingState } from '@shared/ui/loading-state';
import { HouseholdsRepository } from '../data/households.repository';

@Component({
  selector: 'app-invitation-page',
  imports: [Alert, Button, LoadingState, RouterLink],
  template: `
    <h1 class="text-2xl font-semibold" i18n>Invitación a un hogar</h1>
    <div class="mt-4 flex flex-col gap-4">
      @if (!token()) {
        <p i18n>Este enlace no contiene ninguna invitación. Pide que te lo envíen otra vez.</p>
        <a appButton routerLink="/inicio" i18n>Ir al inicio</a>
      } @else if (!auth.user()) {
        <p i18n>Entra o crea una cuenta para ver la invitación. La guardaremos mientras tanto.</p>
        <a appButton routerLink="/acceso" i18n>Entrar</a>
        <a appButton variant="secondary" routerLink="/registro" i18n>Crear una cuenta</a>
      } @else {
        @if (household(); as name) {
          <p i18n>
            Te han invitado a <strong>{{ name }}</strong>. Compartirás la despensa, el menú y la
            compra.
          </p>
          <button appButton type="button" [disabled]="action.busy()" (click)="accept()" i18n>
            Unirme
          </button>
        } @else if (action.busy()) {
          <app-loading-state [rows]="1" />
        }
        <app-alert [message]="action.error()" />
        <button appButton variant="secondary" type="button" (click)="discard()" i18n>
          Descartar invitación
        </button>
      }
    </div>
  `,
})
export class InvitationPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly repository = inject(HouseholdsRepository);
  private readonly context = inject(HouseholdContext);
  private readonly pending = inject(PendingInvitation);
  protected readonly auth = inject(AuthService);
  protected readonly action = new Action();
  protected readonly token = signal<string | null>(null);
  protected readonly household = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const fragment = this.route.snapshot.fragment;
    if (fragment) {
      this.pending.set(fragment);
      // El token deja de verse en la barra de direcciones y en el historial.
      await this.router.navigate([], { replaceUrl: true });
    }
    this.token.set(this.pending.get());
    const token = this.token();
    if (!token || !this.auth.user()) return;
    await this.action.run(async () => {
      const { household, alreadyMember } = await this.repository.previewInvitation(token);
      if (alreadyMember) return this.accept(token);
      this.household.set(household);
    });
  }

  protected async accept(token = this.token()): Promise<void> {
    if (!token) return;
    const join = async () => {
      await this.repository.acceptInvitation(token);
      this.pending.clear();
      await this.context.reload();
      await this.router.navigateByUrl('/inicio');
    };
    // Dentro de otra operación en curso, los errores los recoge ella.
    if (this.action.busy()) return join();
    await this.action.run(join);
  }

  protected async discard(): Promise<void> {
    this.pending.clear();
    await this.router.navigateByUrl('/inicio');
  }
}
