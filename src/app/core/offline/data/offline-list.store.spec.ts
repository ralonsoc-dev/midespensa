import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { STORED_USER_ID } from '@core/supabase/supabase.client';
import { Connection } from '../connection';
import { OfflineList, OfflineListStore } from './offline-list.store';

const list: OfflineList = {
  userId: 'ana',
  householdId: 'casa',
  listId: 'l',
  name: 'Súper',
  savedAt: '2027-01-01T10:00:00Z',
  groups: [],
};

describe('RF-607: copia de la última lista', () => {
  const offline = signal(false);
  const storedUserId = vi.fn<() => string | null>();
  let store: OfflineListStore;
  const never = new Promise<void>(() => undefined);

  beforeEach(() => {
    localStorage.clear();
    offline.set(false);
    storedUserId.mockReturnValue('ana');
    TestBed.configureTestingModule({
      providers: [
        { provide: Connection, useValue: { offline } },
        { provide: STORED_USER_ID, useValue: storedUserId },
      ],
    });
    store = TestBed.inject(OfflineListStore);
  });
  afterEach(() => vi.useRealTimers());

  it('solo la ve quien tiene la sesión', () => {
    store.save(list);
    expect(store.get()).toEqual(list);
    storedUserId.mockReturnValue('luis');
    expect(store.get()).toBeNull();
    storedUserId.mockReturnValue(null);
    expect(store.get()).toBeNull();
  });

  it('se borra cuando deja de cumplir la condición, y una copia dañada no molesta', () => {
    store.save(list);
    store.keepIf((l) => l.householdId === 'casa');
    expect(store.get()).toEqual(list);
    store.keepIf((l) => l.householdId === 'otra');
    expect(store.get()).toBeNull();
    localStorage.setItem('midespensa.offline-list', '{');
    expect(store.get()).toBeNull();
  });

  it('sustituye a la espera sin conexión o si tarda demasiado, pero solo si hay copia', async () => {
    offline.set(true);
    expect(await store.insteadOf(never)).toBe(false);
    store.save(list);
    expect(await store.insteadOf(never)).toBe(true);
    offline.set(false);
    expect(await store.insteadOf(Promise.resolve())).toBe(false);
    vi.useFakeTimers();
    const late = store.insteadOf(never);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await late).toBe(true);
  });
});
