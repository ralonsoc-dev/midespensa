import { TestBed } from '@angular/core/testing';
import { AuthService } from '@core/auth/auth.service';
import { AppError } from '@core/errors/app-error';
import { HouseholdContextRepository } from './data/household-context.repository';
import { HouseholdContext } from './household-context';

const household = (id: string, role: 'owner' | 'member') => ({
  id,
  name: id,
  role,
  timezone: 'Europe/Madrid',
  expiryWarningDays: 3,
});

describe('HouseholdContext', () => {
  const repository = { load: vi.fn(), setLast: vi.fn() };
  let context: HouseholdContext;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user: () => ({ id: 'yo' }) } },
        { provide: HouseholdContextRepository, useValue: repository },
      ],
    });
    context = TestBed.inject(HouseholdContext);
  });

  it('abre el último hogar usado y comparte la carga', async () => {
    repository.load.mockResolvedValue({
      displayName: 'Ana',
      lastHouseholdId: 'b',
      households: [household('a', 'owner'), household('b', 'member')],
    });
    await Promise.all([context.load(), context.load()]);
    expect(repository.load).toHaveBeenCalledOnce();
    expect(context.active()?.id).toBe('b');
    expect(context.isOwner()).toBe(false);

    await context.select('a');
    expect(context.isOwner()).toBe(true);
    expect(repository.setLast).toHaveBeenCalledWith('yo', 'a');
  });

  it('guarda en orden dos cambios de hogar seguidos', async () => {
    const saved: string[] = [];
    repository.setLast.mockImplementation(async (_user: string, id: string) => {
      await new Promise((resolve) => setTimeout(resolve, id === 'a' ? 20 : 0));
      saved.push(id);
    });
    await Promise.all([context.select('a'), context.select('b')]);
    expect(saved).toEqual(['a', 'b']);
  });

  it('usa el primero si el último ya no está disponible', async () => {
    repository.load.mockResolvedValue({
      displayName: 'Ana',
      lastHouseholdId: null,
      households: [household('a', 'owner')],
    });
    await context.load();
    expect(context.active()?.id).toBe('a');
  });

  it('explica el fallo y permite reintentar', async () => {
    repository.load.mockRejectedValueOnce(new AppError('network'));
    await context.load();
    expect(context.error()).toContain('No hay conexión');

    repository.load.mockResolvedValue({ displayName: '', lastHouseholdId: null, households: [] });
    await context.load();
    expect(context.error()).toBeNull();
  });
});
