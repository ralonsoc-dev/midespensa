import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { HouseholdContext } from '@core/household/household-context';
import { Shell } from './shell';

function render(names: string[], error: string | null = null): HTMLElement {
  const households = names.map((name) => ({ id: name, name }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideServiceWorker('', { enabled: false }),
      {
        provide: HouseholdContext,
        useValue: {
          households: signal(households),
          active: signal(households[0]),
          error: signal(error),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(Shell);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('Shell', () => {
  it('muestra los cinco destinos principales en la navegación móvil', () => {
    const navs = render(['Casa']).querySelectorAll('nav');
    const labels = [...(navs[navs.length - 1]?.querySelectorAll('a') ?? [])].map((a) =>
      a.textContent.trim(),
    );
    expect(labels).toEqual(['Inicio', 'Menú', 'Compra', 'Despensa', 'Recetas']);
  });

  it('solo ofrece cambiar de hogar si hay más de uno', () => {
    expect(render(['Casa']).querySelector('select')).toBeNull();
    TestBed.resetTestingModule();
    expect(render(['Casa', 'Playa']).querySelector('select')?.options.length).toBe(2);
  });

  it('muestra el error si no se han podido cargar los hogares', () => {
    expect(render([], 'Sin conexión').querySelector('main')?.textContent).toContain('Sin conexión');
  });
});
