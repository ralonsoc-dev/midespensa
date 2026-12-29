import { TestBed } from '@angular/core/testing';
import { LiveTable } from './data/household-channel';
import { HouseholdChanges } from './household-changes';
import { liveResource } from './live-resource';

type Listener = (table: LiveTable | null) => void;

function setup(loader: (id: string) => Promise<string>) {
  let notify: Listener = () => undefined;
  TestBed.configureTestingModule({
    providers: [
      {
        provide: HouseholdChanges,
        useValue: { listen: (l: Listener) => ((notify = l), () => undefined) },
      },
    ],
  });
  const { data, refresh } = TestBed.runInInjectionContext(() =>
    liveResource({ tables: ['shopping_lists'], params: () => 'a', loader }),
  );
  return { data, refresh, notify: (table: LiveTable | null) => notify(table) };
}

it('solo relee si cambia una de sus tablas y agrupa las ráfagas', async () => {
  let calls = 0;
  const { data, notify } = setup(async () => `v${++calls}`);
  await vi.waitFor(() => expect(data.value()).toBe('v1'));
  notify('inventory_lots');
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(calls).toBe(1);
  notify('shopping_lists');
  notify('shopping_lists');
  notify(null);
  await vi.waitFor(() => expect(data.value()).toBe('v2'));
  expect(calls).toBe(2);
});

it('si falla al actualizar conserva lo que se veía', async () => {
  let fail = false;
  const { data, refresh } = setup(() =>
    fail ? Promise.reject(new Error('sin red')) : Promise.resolve('x'),
  );
  await vi.waitFor(() => expect(data.value()).toBe('x'));
  fail = true;
  await refresh();
  expect(data.value()).toBe('x');
  expect(data.error()).toBeUndefined();
});

it('un aviso a mitad de una lectura provoca otra y descarta la anticuada', async () => {
  const answers: ((value: string) => void)[] = [];
  const { data, refresh } = setup(() => new Promise((resolve) => answers.push(resolve)));
  await vi.waitFor(() => expect(answers).toHaveLength(1));
  answers[0]?.('inicial');
  await vi.waitFor(() => expect(data.value()).toBe('inicial'));
  const done = refresh();
  void refresh();
  answers[1]?.('vieja');
  await vi.waitFor(() => expect(answers).toHaveLength(3));
  expect(data.value()).toBe('inicial');
  answers[2]?.('nueva');
  await done;
  expect(data.value()).toBe('nueva');
});
