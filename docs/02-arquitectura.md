# Arquitectura

Estado: aprobado el 28/12/2026

## 1. Visión general

```mermaid
flowchart TB
  subgraph Dispositivo
    UI[Páginas y componentes] --> ST[Stores con signals]
    ST --> DO[Dominio en TypeScript puro]
    ST --> RE[Repositorios]
    SW[Service worker]
  end
  subgraph Supabase
    AU[Auth]
    API[API REST y RPC]
    RT[Realtime]
    SG[Storage privado]
    DB[(PostgreSQL con RLS)]
  end
  CF[Cloudflare Pages] -->|archivos estáticos| SW
  RE --> AU
  RE --> API
  RE --> SG
  RT -->|avisos de cambio| RE
  API --> DB
  RT --- DB
  SG --- DB
```

No hay servidor propio. El navegador habla directamente con Supabase, así que **la seguridad y la integridad residen en PostgreSQL**; el frontend solo mejora la experiencia.

## 2. Dónde vive cada regla

| Tipo de lógica | Lugar | Ejemplos |
|---|---|---|
| Integridad y permisos | Restricciones, claves foráneas y RLS | Cantidad no negativa, separación entre hogares |
| Operaciones con varios pasos o sobre stock | Funciones PostgreSQL llamadas por RPC | Preparar comida, confirmar compra, generar lista |
| Altas y cambios sencillos | API REST con RLS | Categorías, favoritos, comidas planificadas |
| Cálculos de presentación | TypeScript puro | Escalar raciones, mostrar 1500 g como 1,5 kg |
| Validación de formularios | Frontend, repetida en la base de datos | Campos obligatorios, rangos |

La conversión de unidades existe en SQL y en TypeScript. Un único archivo de casos (`supabase/tests/unit-conversions.json`) alimenta las pruebas de ambos lados para que no diverjan.

## 3. Capas del frontend

```mermaid
flowchart LR
  P[pages] --> U[ui]
  P --> S[state]
  S --> D[domain]
  S --> A[data]
  A --> D
```

- **`pages`**: componentes de ruta. Conectan stores y presentación.
- **`ui`**: componentes sin acceso a datos, solo entradas y salidas.
- **`state`**: un store por caso de uso, con signals de lectura y métodos de acción.
- **`data`**: repositorios. Son lo único que conoce `supabase-js` y traducen filas a modelos.
- **`domain`**: tipos y funciones puras, sin Angular ni Supabase.

ESLint impide las importaciones que se salten estas direcciones. Una funcionalidad solo puede importar de otra lo que exporte su `index.ts`.

## 4. Estructura de carpetas

```text
midespensa/
├─ .github/workflows/          # ci.yml, deploy.yml; backup.yml llegará antes del lanzamiento
├─ docs/
├─ e2e/                        # Playwright
├─ public/
│  ├─ icons/
│  ├─ manifest.webmanifest
│  └─ _headers                 # CSP y cabeceras de seguridad
├─ src/
│  ├─ app/
│  │  ├─ core/                 # Una sola instancia, sin UI de negocio
│  │  │  ├─ auth/              # Sesión y guards
│  │  │  ├─ household/         # Hogar activo
│  │  │  ├─ supabase/          # Cliente y database.types.ts generado
│  │  │  ├─ realtime/
│  │  │  ├─ errors/            # Traducción de errores a mensajes
│  │  │  └─ layout/            # Sidebar y navegación inferior
│  │  ├─ shared/
│  │  │  ├─ ui/                # Botón, tarjeta, diálogo, estados vacíos...
│  │  │  └─ domain/            # Unidades, fechas, búsqueda y alérgenos
│  │  ├─ features/
│  │  │  ├─ auth/
│  │  │  ├─ households/
│  │  │  ├─ dashboard/
│  │  │  ├─ meal-plan/
│  │  │  ├─ inventory/
│  │  │  │  ├─ data/
│  │  │  │  ├─ domain/
│  │  │  │  ├─ state/
│  │  │  │  ├─ ui/
│  │  │  │  ├─ pages/
│  │  │  │  ├─ inventory.routes.ts
│  │  │  │  └─ index.ts        # API pública
│  │  │  ├─ recipes/
│  │  │  ├─ shopping/
│  │  │  ├─ finance/
│  │  │  └─ settings/
│  │  ├─ app.config.ts
│  │  └─ app.routes.ts
│  ├─ environments/
│  └─ styles.css               # Tokens de diseño con Tailwind
├─ supabase/
│  ├─ migrations/              # AAAAMMDDhhmmss_descripcion.sql
│  ├─ tests/                   # pgTAP: RLS, RPC, restricciones y casos de conversión
│  ├─ seed.sql                 # Solo datos de desarrollo
│  └─ config.jsonc
└─ angular.json, package.json, ngsw-config.json...
```

Las demás funcionalidades repiten la estructura interna de `inventory`, pero solo con las carpetas que necesiten.

## 5. Operaciones transaccionales

Los clientes no tienen permiso de escritura directa sobre lotes, movimientos ni compras. Solo pueden cambiarlos con estas funciones:

| Función | Efecto |
|---|---|
| `save_recipe` | Crea o sustituye una receta con sus ingredientes y pasos. El cliente genera el identificador, así que repetirla no la duplica |
| `add_stock` | Crea un lote y su movimiento de entrada |
| `consume_stock` | Consume por caducidad, como consumo o desperdicio |
| `adjust_lot` | Fija la cantidad real de un lote y registra la diferencia |
| `update_lot_details` | Cambia ubicación o caducidad, sin tocar la cantidad |
| `meal_availability` | Solo lectura: lo que necesita y le falta a cada comida |
| `prepare_meal` | Consume las cantidades revisadas y marca la comida como preparada. Si algo no llega, falla o, si se acepta, gasta lo que hay |
| `revert_meal_preparation` | Crea los movimientos inversos y reabre la comida |
| `confirm_purchase` | Crea compra, líneas, lotes y movimientos |
| `register_purchase` | Lo mismo sin lista; sin líneas, solo anota el gasto |
| `update_purchase` | Corrige supermercado, fecha, total y precios, y lleva el coste nuevo a los lotes y a sus movimientos |
| `generate_shopping_list` | Calcula necesidades y actualiza las líneas automáticas |

`spending_by_day` y `spending_by_category` suman el gasto con los permisos de quien llama. La app agrupa por semana o mes, reparte el presupuesto entre las semanas según sus días y compara un periodo en curso con los mismos días del anterior.

El panel de inicio no tiene funciones propias: reúne lo que ya ofrece cada módulo por su `index.ts` y se actualiza en directo con el menú, la despensa y las listas.

La vista `product_prices` calcula cada precio pagado por unidad base, y `waste_by_month` suma lo tirado por mes, producto y motivo con el coste de cada lote. También usan los permisos de quien llama. Un producto sin importe o regalado no cuenta como precio, y lo tirado sin coste conocido se devuelve aparte para mostrarlo como «sin valorar».

Otras funciones cubren operaciones que también exigen atomicidad: `create_household`, `create_invitation`, `revoke_invitation`, `accept_invitation`, `change_member_role`, `remove_member`, `leave_household`, `delete_account`, `save_recipe` y `copy_meal_plan`.

### Contrato común de las funciones de stock

1. Comprobar que `auth.uid()` pertenece al hogar.
2. En la preparación de comidas, bloquear antes la comida. Después, bloquear los productos afectados con `private.lock_product`, por orden de `id` para evitar interbloqueos. Todo cambio de existencias empieza por ese bloqueo, así que dos operaciones sobre el mismo producto nunca se cruzan.
3. Registrar la clave de idempotencia. Si ya existe con la misma petición, devolver el resultado guardado; si la petición es distinta, dar error.
4. Validar, escribir los movimientos y actualizar los lotes.
5. Guardar el resultado. Cualquier fallo revierte todo, incluida la clave.

El cliente genera la clave (UUID) al abrir el diálogo de confirmación y la reutiliza en cada reintento.

### Confirmar una compra

```mermaid
sequenceDiagram
  actor P as Persona
  participant A as App
  participant F as confirm_purchase
  participant D as Tablas
  P->>A: Confirmar compra
  A->>F: clave, supermercado, total y líneas
  F->>D: ¿pertenece al hogar? ¿clave nueva?
  alt Clave ya usada
    F-->>A: resultado original
  else Clave nueva
    F->>D: bloquear lista y líneas pendientes
    F->>D: compra, líneas, lotes y movimientos
    F->>D: marcar líneas como compradas
    F-->>A: resumen
  end
  A-->>P: Inventario actualizado
```

Lo que se confirma tiene que seguir marcado y sin comprar; si otra persona lo ha cambiado, la función falla con `items_changed` y no guarda nada. Cuando no queda nada pendiente, la lista se archiva.

Hay dos protecciones independientes: la clave evita efectos por reintentos, y una restricción única sobre la línea de la lista evita que dos personas la compren dos veces.

### Motor de necesidades

`private.simulate_needs(hogar, desde, hasta, con_opcionales, con_mínimo)` es una única función de lectura que usan el calendario y la lista:

1. Cargar los lotes con cantidad y las comidas planificadas desde hoy hasta el final del periodo.
2. Recorrer las comidas por fecha y franja.
3. Para cada ingrediente, convertir a unidad base y gastar virtualmente los lotes válidos ese día, primero el que antes caduca.
4. Anotar lo que falta en cada comida.
5. Devolver las faltas de las comidas del periodo. Al reponer mínimos, el stock mínimo se trata como una necesidad más tras la última comida, así que se calcula sobre el stock proyectado (RN-18).

El calendario muestra las faltas por comida; la lista las suma por producto. Así, las dos pantallas nunca se contradicen.

## 6. Seguridad

- **RLS en todas las tablas** del esquema `public`, con políticas basadas en `private.my_household_ids()` y `private.my_owned_household_ids()`, que se evalúan una vez por consulta.
- **GRANT explícito por tabla y operación.** `anon` no recibe permisos sobre tablas.
- **Claves foráneas compuestas** `(household_id, id)`, de modo que un registro no pueda apuntar a datos de otro hogar aunque fallara una política.
- **Funciones `SECURITY DEFINER`** solo donde sea imprescindible: comprueban la pertenencia, fijan `search_path = ''` y revocan la ejecución a `public` y `anon`.
- **Claves de API:** el frontend usa solo la clave publicable (`sb_publishable_…`). La secreta no se usa en la aplicación.
- **Fotos** en un bucket privado con rutas `{household_id}/{recipe_id}/{uuid}`, políticas por hogar y URL firmadas de una hora. El dispositivo las reduce a JPEG, lo que también elimina sus metadatos. Se borran con la receta y antes de eliminar el hogar.
- **Invitaciones:** el token se muestra una vez y se guarda solo su hash SHA-256.
- **Cabeceras:** CSP restrictiva, `frame-ancestors 'none'`, `Referrer-Policy` y `Permissions-Policy`.
- **Secretos de despliegue** de repositorio en GitHub, separados por prefijo, y producción solo se lanza a mano.

La sesión se guarda en el almacenamiento del navegador porque no hay servidor. Eso hace que evitar XSS sea prioritario: CSP estricta y sin `bypassSecurityTrust*`.

## 7. Tiempo real

La app se suscribe a los cambios del hogar activo. **El evento solo indica que algo ha cambiado**; el store vuelve a leer los datos afectados, agrupando ráfagas. Es más sencillo y robusto que aplicar cada cambio a mano, sobre todo en borrados y reconexiones.

- Tablas incluidas: listas, líneas, comidas planificadas y lotes.
- Un trigger avisa por un canal privado del hogar (DT-18) y `liveResource` vuelve a leer. Si esa lectura falla, se conserva lo que se veía.
- Al recuperar la conexión o volver a primer plano se recargan los datos.
- Marcar una línea se refleja al momento y se deshace si el servidor lo rechaza.
- Si dos personas editan el mismo campo, prevalece el último cambio. El stock no sigue esta regla: siempre pasa por funciones con bloqueo.

## 8. PWA

- El service worker de Angular guarda la aplicación y sus recursos estáticos. **No guarda respuestas de la API**, para no mezclar datos de cuentas u hogares.
- La última lista abierta se guarda en `localStorage` tal como se ve en pantalla (RF-607). Hay una sola copia por dispositivo, ligada a la persona de la sesión y a su hogar. Se borra al cerrar sesión, al entrar otra persona, al salir del hogar y al archivar o eliminar la lista.
- `/sin-conexion` la muestra sin pedir nada al servidor. Al abrir la app se llega ahí si el navegador no tiene red o si la sesión o el hogar tardan más de 5 segundos. Así también funciona con la sesión caducada, que sin red no se puede renovar.
- Cuando hay versión nueva se avisa; nunca se recarga con un formulario a medias.
- En iOS no hay aviso de instalación automático, así que se muestran instrucciones.

## 9. Diseño

| Uso | Claro | Oscuro |
|---|---|---|
| Fondo | Crema `#FAF8F3` | `#161A17` |
| Superficie | Blanco `#FFFFFF` | `#1F2521` |
| Texto | `#26302A` | `#E8ECE6` |
| Principal | Salvia `#4F6F57` | `#A3BFA8` |
| Borde | `#E3DFD5` | `#343C36` |

- Los colores se definen como variables semánticas; los componentes nunca usan valores directos.
- Los estados no se comunican solo con color: llevan icono y texto.
- Navegación inferior en móvil con cinco destinos: Inicio, Menú, Compra, Despensa y Recetas. Gastos y Ajustes quedan en el menú de perfil. La sidebar de escritorio muestra los siete.
- El tema sigue al sistema y se puede cambiar.
- Zonas táctiles de 44 px como mínimo y márgenes de seguridad de iOS.

El contraste definitivo se comprobará al construir los componentes en la fase 0.

## 10. Pruebas

| Nivel | Herramienta | Qué cubre |
|---|---|---|
| Unitarias | Vitest | Dominio, stores y componentes con lógica |
| Base de datos | pgTAP | RLS, restricciones, funciones y conversiones |
| Extremo a extremo | Playwright y axe, con Supabase local | Recorridos principales, accesibilidad y concurrencia real con varias peticiones a la vez |

Pruebas que no pueden faltar:

- Por cada tabla privada, una persona de otro hogar no puede leer, crear, modificar ni borrar.
- Dos `prepare_meal` simultáneos de la misma comida descuentan una vez.
- Dos `confirm_purchase` simultáneos, con la misma clave o con distinta, no duplican existencias.
- Un fallo en mitad de una compra no deja ningún rastro.
- Después de una secuencia aleatoria de operaciones se cumplen RN-03 y RN-07.
- Recorrido completo: receta → menú → lista → compra → preparación → inventario y gasto.

## 11. Entornos y despliegue

| Entorno | Base de datos | Frontend |
|---|---|---|
| Local | Supabase CLI con Docker | `ng serve` |
| Pruebas | Proyecto Supabase «staging» | Rama `staging` de Cloudflare Pages, desde `main` |
| Producción | Proyecto Supabase «producción» | Lanzamiento manual desde `main` |

```mermaid
flowchart LR
  PR[Pull request] --> CI[Lint, tipos, pruebas y build]
  CI --> M[Merge en main]
  M --> S[Migrar y publicar staging]
  S --> AP{Lanzamiento manual}
  AP --> MP[Migrar producción]
  MP --> DP[Desplegar en Pages]
```

- Las migraciones se aplican antes que el frontend y deben ser compatibles con la versión anterior: primero se añade y, en una entrega posterior, se elimina.
- Una migración aplicada nunca se edita; se corrige con otra.
- Una copia programada exporta la base de datos cifrada a almacenamiento privado, y la restauración se ensaya antes del lanzamiento. Las fotos se copian por separado, porque no forman parte de la exportación SQL.

## 12. Preparación para el futuro

| Funcionalidad | Punto de extensión |
|---|---|
| Código de barras y Open Food Facts | Tabla `product_barcodes` e interfaz `ProductLookup` |
| OCR de tiques | Produce un borrador que se revisa y entra por `confirm_purchase` |
| Notificaciones push | Tabla de suscripciones y tarea programada sobre las consultas de alertas |
| Sobras | Lote creado al preparar una comida, vinculado a ella |
| Recetas inteligentes | Interfaz `RecipeSuggester`; el MVP usa la versión por reglas |
| n8n y Ollama | Webhooks desde el servidor, nunca claves en el navegador |

No se crearán estas tablas ni interfaces hasta que se necesiten. El MVP solo garantiza que el diseño no las impide.
