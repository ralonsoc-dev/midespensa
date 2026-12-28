import { TestBed } from '@angular/core/testing';
import { THEME_STORAGE_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  let systemDark: boolean;
  let notify: (event: { matches: boolean }) => void;

  beforeEach(() => {
    systemDark = false;
    localStorage.clear();
    vi.stubGlobal('matchMedia', () => ({
      matches: systemDark,
      addEventListener: (_: string, listener: typeof notify) => (notify = listener),
    }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('sigue al sistema, también cuando cambia', () => {
    systemDark = true;
    const service = TestBed.inject(ThemeService);
    expect(service.resolved()).toBe('dark');

    notify({ matches: false });
    expect(service.resolved()).toBe('light');
  });

  it('guarda y aplica la preferencia elegida', () => {
    const service = TestBed.inject(ThemeService);
    service.setPreference('dark');
    TestBed.tick();

    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('ignora valores guardados que no reconoce', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'morado');
    expect(TestBed.inject(ThemeService).preference()).toBe('system');
  });
});
