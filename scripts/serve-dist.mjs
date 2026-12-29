// Sirve la compilación como lo hará Cloudflare Pages: cabeceras de _headers y rutas de la SPA.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const DIST = 'dist/midespensa/browser';
const PORT = Number(process.env.PORT ?? 4300);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
};

const headers = Object.fromEntries(
  readFileSync(join(DIST, '_headers'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => /^\s+\S+:/.test(line))
    .map((line) => line.trim().split(/:\s*(.*)/s))
    // Las pruebas usan el Supabase local, que la política publicada no permite.
    .map(([name, value]) => [
      name,
      value
        .replace(/connect-src [^;]*/, '$& http://127.0.0.1:54321 ws://127.0.0.1:54321')
        .replace(/img-src [^;]*/, '$& http://127.0.0.1:54321'),
    ]),
);

createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  let file = path.slice(1) || 'index.html';
  let body;
  try {
    if (file.startsWith('..')) throw new Error('Ruta no válida');
    body = readFileSync(join(DIST, file));
  } catch {
    file = 'index.html';
    body = readFileSync(join(DIST, file));
  }
  response.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] ?? 'text/plain' });
  response.end(body);
}).listen(PORT, () => console.log(`http://localhost:${PORT}`));
