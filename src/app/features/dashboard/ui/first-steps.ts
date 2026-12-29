import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideChevronRight } from '@lucide/angular';

/** RF-203: por dónde empezar en un hogar vacío. */
@Component({
  selector: 'app-first-steps',
  imports: [LucideChevronRight, RouterLink],
  template: `
    <section class="max-w-2xl" aria-labelledby="steps-heading">
      <h2 id="steps-heading" class="text-lg font-semibold" i18n>Primeros pasos</h2>
      <p class="mt-1 mb-4 text-text-muted" i18n>
        Empieza por donde quieras. En cuanto haya algo, aquí verás el resumen del día.
      </p>
      <ol class="divide-y divide-border rounded-2xl border border-border bg-surface">
        @for (step of steps; track step.link; let index = $index) {
          <li>
            <a
              class="flex items-center gap-4 px-5 py-4 hover:bg-surface-muted"
              [routerLink]="step.link"
            >
              <span
                class="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft font-semibold text-primary"
                aria-hidden="true"
                >{{ index + 1 }}</span
              >
              <span class="min-w-0 flex-1">
                <span class="block font-medium">{{ step.title }}</span>
                <span class="block text-sm text-text-muted">{{ step.text }}</span>
              </span>
              <svg lucideChevronRight class="size-5 shrink-0 text-text-muted"></svg>
            </a>
          </li>
        }
      </ol>
    </section>
  `,
})
export class FirstSteps {
  protected readonly steps = [
    {
      link: '/despensa',
      title: $localize`Anota lo que tienes en casa`,
      text: $localize`Elige un producto y añade cuánto queda y cuándo caduca.`,
    },
    {
      link: '/recetas/nueva',
      title: $localize`Guarda una receta`,
      text: $localize`Sabrás si puedes cocinarla con lo que hay.`,
    },
    {
      link: '/menu',
      title: $localize`Planifica las comidas`,
      text: $localize`Al prepararlas se descuenta lo que gastan.`,
    },
    {
      link: '/compra',
      title: $localize`Haz la lista de la compra`,
      text: $localize`Se rellena sola con lo que falta para tu menú.`,
    },
  ];
}
