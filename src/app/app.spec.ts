import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { App } from './app';

describe('App', () => {
  it('muestra los cinco destinos principales en la navegación móvil', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined }));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideServiceWorker('', { enabled: false })],
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const navs = (fixture.nativeElement as HTMLElement).querySelectorAll('nav');
    const labels = [...(navs[navs.length - 1]?.querySelectorAll('a') ?? [])].map((a) =>
      a.textContent.trim(),
    );
    expect(labels).toEqual(['Inicio', 'Menú', 'Compra', 'Despensa', 'Recetas']);
    vi.unstubAllGlobals();
  });
});
