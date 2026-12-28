// Comprueba el paquete de producción: sin claves secretas y dentro del presupuesto (RNF-02 y RNF-05).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { isSecretKey } from './keys.mjs';

const DIST = 'dist/midespensa/browser';
const MAX_INITIAL_KB = 250;

const files = readdirSync(DIST, { recursive: true }).filter((f) =>
  /\.(js|json|html|css|map)$/.test(f),
);
const leaks = files.filter((file) => {
  const text = readFileSync(join(DIST, file), 'utf8');
  const candidates = text.match(/sb_secret_[\w-]{8,}|eyJ[\w-]+\.[\w-]+\.[\w-]+/g) ?? [];
  return candidates.some(isSecretKey);
});
if (leaks.length) {
  console.error(`Clave secreta encontrada en: ${leaks.join(', ')}`);
  process.exit(1);
}

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const initial = new Set([...html.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map((m) => m[1]));
if (!initial.size) throw new Error('No se ha encontrado JavaScript inicial en index.html.');
const kb =
  [...initial].reduce((sum, f) => sum + gzipSync(readFileSync(join(DIST, f))).length, 0) / 1024;

console.log(`JavaScript inicial: ${kb.toFixed(1)} kB comprimidos (máximo ${MAX_INITIAL_KB}).`);
if (kb > MAX_INITIAL_KB) process.exit(1);
