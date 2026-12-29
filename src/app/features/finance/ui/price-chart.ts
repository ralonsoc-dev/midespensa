import { Component, computed, input } from '@angular/core';
import { formatDate, formatShortDay } from '@shared/domain/dates';
import { UnitCode } from '@shared/domain/units';
import { PricePoint, formatPrice, plot } from '../domain/price';

/** RF-704: evolución del precio. Los mismos datos están en la tabla de compras de la página. */
@Component({
  selector: 'app-price-chart',
  template: `
    <div role="img" [attr.aria-label]="summary()">
      <div class="flex gap-3">
        <div class="flex flex-col justify-between py-1 text-right text-sm text-text-muted">
          <span>{{ format(highest()) }}</span>
          @if (highest() !== lowest()) {
            <span>{{ format(lowest()) }}</span>
          }
        </div>
        <div class="min-w-0 flex-1 border-b border-l border-border p-4">
          <div class="relative h-36">
            <svg
              class="absolute inset-0 size-full overflow-visible text-primary"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <polyline
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linejoin="round"
                vector-effect="non-scaling-stroke"
                [attr.points]="line()"
              />
            </svg>
            @for (point of plotted(); track point.id) {
              <span
                class="group absolute grid size-6 -translate-x-1/2 translate-y-1/2 place-items-center"
                [style.left.%]="point.x"
                [style.bottom.%]="point.y"
              >
                <span class="size-2.5 rounded-full bg-primary ring-2 ring-surface"></span>
                <span
                  class="pointer-events-none absolute bottom-6 z-10 hidden rounded-lg border border-border bg-surface px-2 py-1 text-sm whitespace-nowrap shadow-sm group-hover:block"
                  [class]="point.x < 50 ? 'left-0' : 'right-0'"
                >
                  <span class="block font-medium">{{ format(point.price) }}</span>
                  <span class="block text-text-muted">{{ date(point.date) }}</span>
                  @if (point.store) {
                    <span class="block text-text-muted">{{ point.store }}</span>
                  }
                </span>
              </span>
            }
          </div>
        </div>
      </div>
      <div class="mt-1 flex justify-between pl-20 text-sm text-text-muted">
        <span>{{ day(plotted()[0]?.date ?? '') }}</span>
        <span>{{ day(plotted().at(-1)?.date ?? '') }}</span>
      </div>
    </div>
  `,
})
export class PriceChart {
  /** Al menos dos, de días distintos. */
  readonly points = input.required<readonly PricePoint[]>();
  readonly unit = input.required<UnitCode>();

  protected readonly date = formatDate;
  protected readonly day = formatShortDay;
  protected readonly plotted = computed(() => plot(this.points()));
  protected readonly line = computed(() =>
    this.plotted()
      .map(({ x, y }) => `${x},${100 - y}`)
      .join(' '),
  );
  protected readonly highest = computed(() => Math.max(...this.points().map((p) => p.price)));
  protected readonly lowest = computed(() => Math.min(...this.points().map((p) => p.price)));
  protected readonly summary = computed(
    () =>
      $localize`Evolución del precio, entre ${this.format(this.lowest())} y ${this.format(this.highest())}`,
  );

  protected format(price: number): string {
    return formatPrice(price, this.unit());
  }
}
