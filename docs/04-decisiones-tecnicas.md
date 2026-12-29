# Decisiones técnicas

Estado: aprobadas el 28/12/2026

Cada decisión indica qué se elige, por qué y qué coste tiene. Las que cambien se marcarán como sustituidas, sin borrarse.

## DT-01 · Versiones

Versiones comprobadas en el registro de npm y en nodejs.org el 28/12/2026:

| Dependencia | Versión | Nota |
|---|---|---|
| Node.js | 26.15.1 LTS | Angular 22 admite `>=26.0.0` |
| Angular | 22.3.x | |
| TypeScript | **6.0.3** | La última es 7.1.2, pero Angular 22 exige `>=6.0 <6.1` |
| Tailwind CSS | 4.3.x | |
| supabase-js | 2.121.x | |
| Supabase CLI | 3.8.x | |
| Vitest | 5.1.x | Admitida por `@angular/build` |
| Playwright | 1.66.x | |
| ESLint / angular-eslint | 10.x / 22.9.x | |
| Iconos | `@lucide/angular` 1.96.x | `lucide-angular` está obsoleto |

Las versiones se fijan con `package-lock.json`. TypeScript se actualiza solo cuando lo permita Angular.

## DT-02 · Lógica crítica en PostgreSQL

**Decisión:** las operaciones de stock, compra y preparación son funciones de base de datos.

**Motivo:** el navegador no puede garantizar una transacción de varias llamadas, y no hay servidor propio. **Descartado:** Edge Functions, que añaden otro entorno y necesitarían igualmente una función SQL para la transacción.

**Coste:** parte de la lógica está en PL/pgSQL. Se compensa con pgTAP y funciones pequeñas.

## DT-03 · Movimientos inmutables y cantidad guardada en el lote

**Decisión:** los movimientos son el historial y `inventory_lots.quantity` guarda el saldo. Ambos cambian en la misma transacción.

**Motivo:** consultar el stock es rápido y la restricción `quantity >= 0` se aplica en la base de datos. **Descartado:** calcular siempre el saldo a partir de los movimientos.

**Coste:** el saldo podría divergir; lo impiden la ausencia de escritura directa y una prueba de RN-07.

## DT-04 · Stock en unidad base

**Decisión:** g, ml o ud según el producto. La unidad original se conserva en recetas y compras.

**Motivo:** sumar y comparar no requiere conversiones. Las equivalencias por producto resuelven el caso habitual de comprar cebollas por kilos y cocinarlas por unidades.

## DT-05 · Necesidades calculadas por simulación cronológica

**Decisión:** recorrer las comidas desde hoy, consumiendo virtualmente los lotes válidos cada día.

**Motivo:** restar «total necesario menos stock total» falla en dos casos comunes: cuando el periodo empieza más tarde y cuando un lote caduca antes de usarse.

**Coste:** más complejo que una resta. Se usa el mismo motor en el calendario y en la lista.

## DT-06 · Signals sin librería de estado

**Decisión:** stores propios con signals. RxJS solo para eventos.

**Motivo:** el estado es, sobre todo, una copia de los datos del servidor. NgRx añadiría estructura que hoy no se necesita.

## DT-07 · Signal Forms

**Decisión:** usar Signal Forms.

**Validado en la fase 0 con una prueba de concepto**: listas dinámicas que conservan su estado al reordenar, validación entre campos y errores del servidor. El formulario de recetas ya lo usa y sus pruebas sustituyen a aquella.

## DT-08 · Componentes propios con Tailwind y Angular CDK

**Decisión:** CDK para diálogos, foco y arrastrar; el aspecto es propio. CDK aún no se ha instalado: los diálogos usan el elemento nativo, las listas se ordenan con botones y las comidas se arrastran con la función del navegador. En táctil y con teclado, se mueven desde su formulario.

**Motivo:** permite una identidad visual propia sin reescribir la accesibilidad. **Descartado:** Angular Material, por el esfuerzo de adaptar su aspecto.

## DT-09 · `household_id` en todas las tablas hijas

**Decisión:** repetir la columna y usar claves foráneas compuestas.

**Motivo:** políticas RLS simples y rápidas, más una segunda barrera contra referencias cruzadas. **Coste:** redundancia, sin riesgo de incoherencia porque la controla la clave foránea.

## DT-10 · Claves publicables de Supabase

**Decisión:** usar `sb_publishable_…` desde el principio.

**Motivo:** Supabase está retirando `anon` y `service_role`. Su documentación da fechas distintas, entre finales de 2026 y principios de 2027.

Los proyectos nuevos también exigen GRANT explícitos para acceder a las tablas por la API, así que cada migración los incluirá.

## DT-11 · Cloudflare Pages

**Decisión:** mantener Pages, como se pidió.

**A tener en cuenta:** sigue teniendo soporte, aunque varias fuentes indican que Cloudflare recomienda Workers con recursos estáticos para proyectos nuevos. Al ser una aplicación estática, migrar afectaría a la configuración de despliegue, no al código.

Wrangler crea ya los proyectos nuevos en Workers. Este se creó en Pages con `wrangler pages project create midespensa --production-branch main --force`; los comandos posteriores no necesitan `--force`.

## DT-12 · Lectura sin conexión, sin edición

**Decisión:** solo se puede consultar la última lista.

**Motivo:** editar sin conexión exige una cola y resolver conflictos. Se propone como primera mejora tras el MVP.

## DT-13 · Textos preparados para traducción

**Decisión:** `@angular/localize` con `es` como idioma de origen desde el primer componente.

**Motivo:** añadirlo ahora cuesta poco y extraer los textos después, mucho.

## DT-14 · Correo

**Decisión:** SMTP externo con plan gratuito para recuperar contraseñas. Las invitaciones se comparten como enlace, sin enviar correo.

**Motivo:** el servicio integrado de Supabase está pensado para pruebas. **Propuesto:** Brevo. No es imprescindible mientras el registro esté cerrado (DT-16); sin él, la recuperación de contraseña no funciona en los entornos publicados.

## DT-15 · Producción se lanza a mano

**Decisión:** `main` se publica en staging y producción se despliega con un lanzamiento manual en GitHub Actions.

**Motivo:** ofrece el mismo control que una aprobación por entorno sin depender del plan de GitHub.

## DT-16 · Registro cerrado

**Decisión:** nadie puede crearse una cuenta. La administración las crea en el panel de Supabase. Se bloquea en el servidor de Auth, no solo en la interfaz.

**Motivo:** la aplicación es para un grupo conocido de personas. Crear usuarios desde la propia aplicación exigiría la clave secreta en un servidor propio, algo que el panel ya resuelve.

## Fuentes

- [Registro de npm](https://registry.npmjs.org/@angular/core/latest) y [versiones de Node.js](https://nodejs.org/dist/index.json)
- [Migración a claves publicables de Supabase](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys) y [claves de API](https://supabase.com/docs/guides/api/api-keys)
- [Límites del plan gratuito de Supabase](https://supabase.com/pricing)
- [Migrar de Pages a Workers](https://developers.cloudflare.com/workers/static-assets/migrate-from-pages/) y [comparación de 2026](https://mecanik.dev/en/posts/cloudflare-pages-vs-workers-which-to-use-in-2026/)
- [Angular 22 en InfoQ](https://infoq.com/news/2026/08/angular-v22-released) y [Ninja Squad](https://blog.ninja-squad.com/2026/06/03/what-is-new-angular-22.0)

Lo relativo a Supabase, Cloudflare y Signal Forms procede de resúmenes de búsqueda. Se contrastará con la documentación oficial al empezar la fase que lo use.

## DT-17 · Sin tabla de semanas

**Decisión:** cada comida guarda su fecha y no hay tabla `meal_plans`, prevista en el modelo inicial.

**Motivo:** esa tabla solo aportaba notas semanales, que ningún requisito pide, y obligaba a crear semanas al planificar, mover y copiar.

## DT-18 · Avisos en directo por canal privado

**Decisión:** un trigger por operación envía a `household:<id>` qué tabla ha cambiado, con Realtime Broadcast. No se usa la replicación de cambios de Supabase (`postgres_changes`).

**Motivo:** esa replicación no filtra los borrados por hogar y manda un mensaje por fila. Con el canal, una política sobre `realtime.messages` decide quién escucha, no viajan datos y una operación de muchas filas avisa una vez por tabla.

## DT-19 · Gráficas sin librería

**Decisión:** las gráficas de Gastos son HTML con los colores del tema. No se usa Chart.js, previsto al principio.

**Motivo:** hay una sola serie y pocas barras. Así cada barra es un enlace que funciona con teclado y lector de pantalla, sigue el tema oscuro y no suma peso. Se revisará si alguna gráfica necesita varias series o muchos puntos.
