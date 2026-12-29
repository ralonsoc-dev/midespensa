# Guía de desarrollo

## Requisitos

| Herramienta | Para qué | Instalación en Windows |
|---|---|---|
| Node.js 26 | Todo | `winget install OpenJS.NodeJS.LTS` |
| Git | Control de versiones | `winget install Git.Git` |
| Docker Desktop | Base de datos local | [docker.com](https://www.docker.com/products/docker-desktop/), con WSL 2 |

La interfaz se puede desarrollar sin Docker. Solo hace falta para los comandos `db:*`.

## Puesta en marcha

```powershell
npm ci
```

```powershell
npm start
```

La aplicación queda en `http://localhost:4200`.

### Conectar con Supabase

1. Copia `.env.example` como `.env`.
2. Rellena la URL y la clave **publicable** (`sb_publishable_…`). En local las muestra `npx supabase status`.
3. Reinicia `npm start`.

Los scripts generan `src/environments/environment.ts` a partir de esos valores y se detienen si detectan una clave secreta. Ni `.env` ni ese archivo se suben al repositorio.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run lint` | Reglas de código, accesibilidad y límites entre capas |
| `npm run format` | Formatea el código |
| `npm test` | Pruebas unitarias |
| `npm run build` | Compilación de producción |
| `npm run check:bundle` | Busca claves secretas y mide el tamaño inicial |
| `npm run e2e` | Pruebas de extremo a extremo sobre la última compilación |
| `npm run serve:dist` | Sirve la compilación con las cabeceras de producción |
| `npm run db:start` | Arranca Supabase local |
| `npm run db:stop` | Lo detiene y conserva los datos |
| `npm run db:reset` | Recrea la base de datos con todas las migraciones |
| `npm run db:test` | Pruebas de base de datos |
| `npm run db:types` | Regenera los tipos de TypeScript tras cambiar el esquema |
| `npm run env:local` | Escribe en `.env` los valores del Supabase local (sustituye los que haya) |

Las pruebas e2e necesitan el Supabase local en marcha y una compilación que apunte a él: `db:start`, `env:local`, `build` y `e2e`. Crean cuentas `e2e-…@example.com` que desaparecen con `db:reset`. En local usan Microsoft Edge; en CI, Chromium, Firefox y WebKit. Contra staging solo se prueban las páginas públicas:

```powershell
$env:E2E_BASE_URL='https://staging.midespensa-8je.pages.dev'; npm run e2e; Remove-Item Env:E2E_BASE_URL
```

### Base de datos local

Docker Desktop debe estar abierto. `db:start` arranca solo base de datos, autenticación, API, tiempo real, almacenamiento y correo de prueba (`http://127.0.0.1:54324`). Deja fuera Studio y otros servicios para ahorrar memoria: en un equipo de 8 GB, los contenedores usan unos 700 MB en reposo.

## Crear usuarios

El registro está cerrado. En el panel de Supabase del entorno: **Authentication → Users → Add user → Create new user**, con **Auto Confirm User** marcado y una contraseña de al menos 10 caracteres. La persona puede poner su nombre después en **Ajustes → Cuenta**.

En cada entorno nuevo hay que desactivar **Allow new users to sign up** en **Authentication → Sign In / Providers**.

## Migraciones

```powershell
npx supabase migration new nombre_descriptivo
```

- Toda tabla nueva necesita RLS, políticas y `GRANT` explícitos. `supabase/tests/00_security.test.sql` falla si falta RLS o si `anon` obtiene permisos.
- Una migración ya aplicada en staging o producción no se edita.

## Despliegue

`ci.yml` se ejecuta en cada pull request. `deploy.yml` publica `main` en staging; producción se lanza a mano en **Actions → Despliegue → Run workflow**.

### Configuración inicial

1. En Supabase, crea dos proyectos: staging y producción.
2. Crea el proyecto de Pages: `npx wrangler@4 pages project create midespensa --production-branch main --force`.
3. En GitHub, abre **Settings → Secrets and variables → Actions** y crea estos valores de repositorio. Los que empiezan por `STAGING_` se repiten con `PRODUCTION_` para producción:

| Nombre | Tipo |
|---|---|
| `STAGING_SUPABASE_URL` | Variable |
| `STAGING_SUPABASE_PUBLISHABLE_KEY` | Variable |
| `STAGING_SUPABASE_DB_URL` | Variable: conexión «Session pooler», **sin contraseña** |
| `CLOUDFLARE_ACCOUNT_ID` | Variable |
| `STAGING_SUPABASE_DB_PASSWORD` | Secreto |
| `CLOUDFLARE_API_TOKEN` | Secreto, limitado a editar Pages |

4. Crea la variable `DEPLOY_ENABLED` con valor `true`. Hasta entonces solo se ejecuta la CI.

La clave secreta de Supabase no se usa en ningún paso.
