import { AppError, errorMessage, toAppError, unwrap } from './app-error';

describe('toAppError', () => {
  it.each([
    [{ code: 'P0001', message: 'last_owner' }, 'last_owner'],
    [{ code: '42501', message: 'permission denied' }, 'not_allowed'],
    [{ code: '23505', message: 'duplicate key' }, 'duplicate'],
    [{ code: 'invalid_credentials', message: 'Invalid login' }, 'invalid_credentials'],
    [{ code: '', message: 'TypeError: Failed to fetch' }, 'network'],
    [{ message: 'TypeError: Load failed' }, 'network'], // Safari
    [{ name: 'AuthRetryableFetchError', message: '{}' }, 'network'],
  ])('%o → %s', (error, code) => expect(toAppError(error).code).toBe(code));
});

it('no muestra detalles internos de errores desconocidos', () => {
  expect(errorMessage(new AppError('XX000'))).toBe('Algo ha fallado. Inténtalo de nuevo.');
  expect(errorMessage(new Error('secreto'))).not.toContain('secreto');
});

it('unwrap devuelve los datos o lanza', () => {
  expect(unwrap({ data: 1, error: null })).toBe(1);
  expect(() => unwrap({ data: null, error: { code: 'P0001', message: 'last_owner' } })).toThrow(
    'last_owner',
  );
});

it.each([0, 504])('sin conexión, con estado %i, lo explica en cualquier navegador', (status) => {
  expect(() => unwrap({ data: null, error: { message: 'x' }, status })).toThrow('network');
});
