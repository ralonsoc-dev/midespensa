import { Component, computed, input, output, signal } from '@angular/core';
import { matches } from '@shared/domain/search';

const MAX_RESULTS = 6;
let nextId = 0;

/** Busca un producto del catálogo o propone usar el texto escrito. */
@Component({
  selector: 'app-product-picker',
  template: `
    <label class="font-medium" [attr.for]="id">{{ label() }}</label>
    <input
      #field
      type="search"
      autocomplete="off"
      maxlength="80"
      class="min-h-11 w-full rounded-xl border border-border bg-surface px-3"
      placeholder="Escribe un producto"
      i18n-placeholder
      [id]="id"
      [value]="query()"
      (input)="query.set(field.value)"
      (keydown.enter)="$event.preventDefault(); pickExact()"
    />
    @if (query().trim()) {
      <ul class="flex flex-wrap gap-2">
        @for (product of results(); track product.id) {
          <li>
            <button type="button" [class]="option" (click)="pick(product.id); field.focus()">
              {{ product.name }}
            </button>
          </li>
        }
        @if (!exact()) {
          <li>
            <button type="button" [class]="option" (click)="create()">
              {{ createLabel() }} «{{ query().trim() }}»
            </button>
          </li>
        }
      </ul>
    }
  `,
  host: { class: 'flex flex-col gap-2' },
})
export class ProductPicker {
  readonly products = input.required<readonly { id: string; name: string; archived: boolean }[]>();
  readonly label = input.required<string>();
  readonly createLabel = input.required<string>();
  readonly picked = output<string>();
  readonly created = output<string>();

  protected readonly id = `product-picker-${nextId++}`;
  protected readonly option =
    'min-h-11 cursor-pointer rounded-xl border border-primary bg-primary-soft px-3 text-left';
  protected readonly query = signal('');
  private readonly active = computed(() => this.products().filter((p) => !p.archived));
  protected readonly results = computed(() =>
    this.active()
      .filter((p) => matches(p.name, this.query()))
      .slice(0, MAX_RESULTS),
  );
  protected readonly exact = computed(() => {
    const name = this.query().trim().toLowerCase();
    return this.active().find((p) => p.name.trim().toLowerCase() === name);
  });

  protected pickExact(): void {
    const product = this.exact();
    if (product) this.pick(product.id);
  }

  protected pick(id: string): void {
    this.query.set('');
    this.picked.emit(id);
  }

  protected create(): void {
    const name = this.query().trim();
    this.query.set('');
    this.created.emit(name);
  }
}
