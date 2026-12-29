import { fromRecipeForm, rowProblem, toRecipeForm } from './recipe-form';

const content = {
  title: 'Pisto',
  description: '',
  servings: 4,
  prepMinutes: 10,
  cookMinutes: null,
  tags: ['cena', 'verdura'],
  ingredients: [
    { productId: 'a', quantity: 2, unit: 'unit' as const, optional: false, note: '' },
    { productId: 'sal', quantity: null, unit: null, optional: true, note: 'gruesa' },
  ],
  steps: [{ instruction: 'Pica', minutes: 5 }],
};

it('abrir y guardar sin cambios conserva la receta', () =>
  expect(fromRecipeForm(toRecipeForm(content, new Map()))).toEqual(content));

it('RN-10: pide la equivalencia solo si hay cantidad', () => {
  const product = { displayUnit: 'g' as const, unitWeight: null, density: null };
  expect(rowProblem({ quantity: 1, unit: 'unit' }, product)).toEqual(['unitWeight']);
  expect(rowProblem({ quantity: null, unit: 'unit' }, product)).toEqual([]);
  expect(rowProblem({ quantity: 1, unit: 'kg' }, product)).toEqual([]);
});
