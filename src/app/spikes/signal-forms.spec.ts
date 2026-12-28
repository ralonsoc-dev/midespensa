import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  FormField,
  applyEach,
  form,
  min,
  required,
  submit,
  validate,
} from '@angular/forms/signals';

/*
 * Prueba de concepto de DT-07: lo que necesitará el formulario de recetas.
 * Se elimina en la fase 3, cuando exista el formulario real.
 */
interface Ingredient {
  name: string;
  quantity: number | null;
  unit: string;
}

@Component({
  selector: 'app-recipe-form-spike',
  imports: [FormField],
  template: `
    <input id="title" [formField]="recipe.title" />
    <input id="servings" type="number" [formField]="recipe.servings" />
    @for (item of recipe.ingredients; track item) {
      <input class="name" [formField]="item.name" />
      <input class="quantity" type="number" [formField]="item.quantity" />
      <input class="unit" [formField]="item.unit" />
    }
  `,
})
class RecipeFormSpike {
  readonly model = signal({ title: '', servings: 4, ingredients: [] as Ingredient[] });
  readonly recipe = form(this.model, (path) => {
    required(path.title, { message: 'Escribe un título' });
    min(path.servings, 1);
    applyEach(path.ingredients, (item) => {
      required(item.name);
      // Cantidad y unidad van juntas; ambas vacías significa «al gusto».
      validate(item.unit, ({ value, valueOf }) =>
        (valueOf(item.quantity) === null) === (value() === '')
          ? undefined
          : { kind: 'quantityUnit', message: 'Indica cantidad y unidad, o ninguna' },
      );
    });
  });

  add(ingredient: Ingredient): void {
    this.model.update((m) => ({ ...m, ingredients: [...m.ingredients, ingredient] }));
  }

  remove(index: number): void {
    this.model.update((m) => ({ ...m, ingredients: m.ingredients.filter((_, i) => i !== index) }));
  }

  moveUp(index: number): void {
    this.model.update((m) => {
      const ingredients = [...m.ingredients];
      ingredients.splice(index - 1, 0, ...ingredients.splice(index, 1));
      return { ...m, ingredients };
    });
  }
}

describe('Signal Forms para recetas', () => {
  const setup = async () => {
    const fixture = TestBed.createComponent(RecipeFormSpike);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const type = async (selector: string, value: string) => {
      const input = root.querySelector<HTMLInputElement>(selector);
      if (!input) throw new Error(`No existe ${selector}`);
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const names = () =>
      [...root.querySelectorAll<HTMLInputElement>('.name')].map((input) => input.value);
    return { fixture, spike: fixture.componentInstance, type, names };
  };

  it('valida y enlaza campos simples', async () => {
    const { spike, type } = await setup();
    expect(spike.recipe.title().errors()[0]?.message).toBe('Escribe un título');
    await type('#title', 'Lentejas');
    await type('#servings', '0');
    expect(spike.model().title).toBe('Lentejas');
    expect(spike.recipe.title().valid()).toBe(true);
    expect(spike.recipe.servings().valid()).toBe(false);
  });

  it('valida cantidad y unidad en conjunto dentro de una lista', async () => {
    const { fixture, spike, type } = await setup();
    spike.add({ name: 'Sal', quantity: null, unit: '' });
    await fixture.whenStable();
    expect(spike.recipe.ingredients().valid()).toBe(true);
    await type('.quantity', '5');
    expect(spike.recipe.ingredients().valid()).toBe(false);
    await type('.unit', 'g');
    expect(spike.recipe.ingredients().valid()).toBe(true);
    expect(spike.model().ingredients[0]?.quantity).toBe(5);
  });

  it('conserva valores y estado al reordenar y quitar', async () => {
    const { fixture, spike, names } = await setup();
    for (const name of ['A', 'B', 'C']) spike.add({ name, quantity: null, unit: '' });
    await fixture.whenStable();
    spike.recipe.ingredients[2]?.name().markAsTouched();

    spike.moveUp(2);
    await fixture.whenStable();
    expect(names()).toEqual(['A', 'C', 'B']);
    expect(spike.recipe.ingredients[1]?.name().touched()).toBe(true);

    spike.remove(0);
    await fixture.whenStable();
    expect(names()).toEqual(['C', 'B']);
    expect(spike.recipe.ingredients[0]?.name().touched()).toBe(true);
  });

  it('solo envía si es válido y muestra errores del servidor en su campo', async () => {
    const { spike, type } = await setup();
    const save = vi.fn(async (recipe: typeof spike.recipe) => ({
      kind: 'server',
      message: 'Ya existe',
      fieldTree: recipe.title,
    }));
    await submit(spike.recipe, save);
    expect(save).not.toHaveBeenCalled();

    await type('#title', 'Lentejas');
    await submit(spike.recipe, save);
    expect(save).toHaveBeenCalledOnce();
    expect(spike.recipe.title().errors()[0]?.message).toBe('Ya existe');
  });
});
