import fixture from '../../../../supabase/tests/unit-conversions.json';
import {
  UNITS,
  UnitCode,
  baseUnit,
  convertQuantity,
  convertibleUnits,
  formatQuantity,
} from './units';

it('las unidades coinciden con las de la base de datos', () => {
  const units = Object.entries(UNITS).map(([code, u]) => ({
    code,
    dimension: u.dimension,
    factor: u.factor,
  }));
  expect(units).toEqual(fixture.units);
});

it.each(fixture.conversions)(
  'RN-08/RN-09: $quantity $from → $to',
  ({ quantity, from, to, unitWeight, density, expected }) => {
    const result = convertQuantity(quantity, from as UnitCode, to as UnitCode, {
      unitWeight,
      density,
    });
    if (expected === null) expect(result).toBeNull();
    else expect(result).toBeCloseTo(expected, 3);
  },
);

it('ofrece solo las unidades convertibles', () => {
  expect(convertibleUnits('g', { unitWeight: null, density: null })).toEqual(['g', 'kg']);
  expect(convertibleUnits('unit', { unitWeight: 150, density: null })).toEqual(['g', 'kg', 'unit']);
});

it('muestra las cantidades en la unidad elegida', () => {
  expect(formatQuantity(1500, 'kg')).toBe('1,5 kg');
  expect(formatQuantity(6, 'unit')).toBe('6 ud.');
  expect(baseUnit('l')).toBe('ml');
});
