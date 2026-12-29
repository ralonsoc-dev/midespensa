import { TestBed } from '@angular/core/testing';
import { CanActivateFn, provideRouter, UrlTree } from '@angular/router';
import { HouseholdContext } from '@core/household/household-context';
import { householdGuard } from '@core/household/household.guard';
import { PendingInvitation } from '@core/household/pending-invitation';
import { OfflineListStore } from '@core/offline/data/offline-list.store';
import { authGuard, guestGuard } from './auth.guards';
import { AuthService } from './auth.service';

interface State {
  user?: object | null;
  active?: object | null;
  error?: string | null;
  invitation?: string | null;
  copy?: object | null;
  stuck?: boolean;
}

async function run(guard: CanActivateFn, state: State): Promise<string | boolean> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: { ready: Promise.resolve(), user: () => state.user ?? null },
      },
      {
        provide: HouseholdContext,
        useValue: {
          load: () => Promise.resolve(),
          active: () => state.active ?? null,
          error: () => state.error ?? null,
        },
      },
      {
        provide: OfflineListStore,
        useValue: {
          get: () => state.copy ?? null,
          insteadOf: () => Promise.resolve(state.stuck ?? false),
        },
      },
      { provide: PendingInvitation, useValue: { get: () => state.invitation ?? null } },
    ],
  });
  const result = await TestBed.runInInjectionContext(() => guard({} as never, {} as never));
  return result instanceof UrlTree ? result.toString() : (result as boolean);
}

describe('protección de rutas', () => {
  it.each<[string, CanActivateFn, State, string | boolean]>([
    ['sin sesión no se entra', authGuard, {}, '/acceso'],
    ['sin conexión se abre la copia', authGuard, { user: {}, stuck: true }, '/sin-conexion'],
    ['si no se pudo renovar la sesión, también', authGuard, { copy: {} }, '/sin-conexion'],
    ['si el hogar no carga, también', householdGuard, { stuck: true }, '/sin-conexion'],
    ['con sesión se entra', authGuard, { user: {} }, true],
    ['con sesión no se vuelve al acceso', guestGuard, { user: {} }, '/inicio'],
    ['sin hogar se pide crear uno', householdGuard, {}, '/bienvenida'],
    ['con hogar se entra', householdGuard, { active: {} }, true],
    ['un fallo de carga no obliga a crear otro hogar', householdGuard, { error: 'x' }, true],
    [
      'una invitación pendiente va primero',
      householdGuard,
      { active: {}, invitation: 't' },
      '/invitacion',
    ],
  ])('%s', async (_name, guard, state, expected) => {
    expect(await run(guard, state)).toBe(expected);
  });
});
