import { toForm, fromForm } from './product';
import { Lot, expiryStatus, inFilter, summarize, withStock } from './stock';

const TODAY = '2027-01-10';
const lot = (quantity: number, expiresOn: string | null, productId = 'p'): Lot => ({
  id: `${quantity}-${expiresOn}`,
  productId,
  locationId: null,
  quantity,
  expiresOn,
});

it.each([
  ['2027-01-09', 'expired'],
  ['2027-01-10', 'soon'],
  ['2027-01-13', 'soon'],
  ['2027-01-14', 'ok'],
  [null, 'ok'],
])('RF-405: %s está %s', (date, status) => expect(expiryStatus(date, TODAY, 3)).toBe(status));

it('RN-05: lo caducado no cuenta como disponible', () => {
  expect(
    summarize(
      [lot(500, '2027-01-12'), lot(200, '2027-01-11'), lot(100, null), lot(50, '2027-01-01')],
      TODAY,
      3,
    ),
  ).toEqual({ available: 800, expired: 50, soon: '2027-01-11' });
});

it('RF-405: el stock es bajo si lo disponible no llega al mínimo', () => {
  const product = { ...fromForm({ ...toForm(null), minStock: 100 }), id: 'p', archived: false };
  const low = (over: object, lots: Lot[]) =>
    withStock([{ ...product, ...over }], lots, TODAY, 3)[0]?.low;
  expect(low({}, [])).toBe(true);
  expect(low({}, [lot(99, null), lot(500, '2027-01-01')])).toBe(true);
  expect(low({}, [lot(100, null)])).toBe(false);
  expect(low({ minStock: 0 }, [])).toBe(false);
  expect(low({ tracksInventory: false }, [])).toBe(false);
  expect(low({ archived: true }, [])).toBe(false);
});

it('cada filtro muestra lo suyo', () => {
  const base = { ...fromForm(toForm(null)), archived: false };
  const products = withStock(
    [
      { ...base, id: 'vacio' },
      { ...base, id: 'bajo', minStock: 5 },
      { ...base, id: 'pronto' },
      { ...base, id: 'caducado' },
      { ...base, id: 'archivado', archived: true },
    ],
    [lot(1, '2027-01-11', 'pronto'), lot(1, '2027-01-01', 'caducado')],
    TODAY,
    3,
  );
  const ids = (filter: Parameters<typeof inFilter>[1]) =>
    products.filter((p) => inFilter(p, filter)).map((p) => p.id);
  expect(ids('all')).toEqual(['vacio', 'bajo', 'pronto', 'caducado']);
  expect(ids('home')).toEqual(['pronto', 'caducado']);
  expect(ids('low')).toEqual(['bajo']);
  expect(ids('soon')).toEqual(['pronto']);
  expect(ids('expired')).toEqual(['caducado']);
  expect(ids('archived')).toEqual(['archivado']);
});
