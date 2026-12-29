# PRD: MiDespensa

Estado: aprobado el 28/12/2026

## 1. Problema y objetivo

En un hogar, el menú, la despensa, las recetas, la compra y el gasto suelen vivir en sitios distintos. El mismo dato se apunta varias veces y se acaba comprando lo que ya había o tirando lo que caducó.

MiDespensa une esos módulos en un único ciclo:

```mermaid
flowchart LR
  R[Recetas] --> C[Calendario]
  C -->|necesidades menos stock| L[Lista de la compra]
  L -->|confirmar compra| I[Inventario]
  C -->|confirmar preparación| I
  I -->|qué puedo cocinar| R
  L -->|importes| G[Gasto]
  I -->|desperdicio| G
```

**El MVP cumple su objetivo si** un hogar puede planificar una semana, generar la lista, comprar y cocinar sin introducir dos veces el mismo dato, y el inventario resultante coincide con la realidad.

### Usuarios

| Perfil | Necesidad principal |
|---|---|
| Quien planifica | Montar el menú semanal rápido y saber qué falta |
| Quien compra | Lista clara en el móvil, sincronizada y ordenada por secciones |
| Quien cocina | Ver la receta ajustada a los comensales y descontar lo usado |
| Quien administra el hogar | Invitar a miembros, fijar presupuesto y ver el gasto |

## 2. Alcance

**Dentro del MVP:** los siete módulos descritos abajo, PWA instalable, tema claro y oscuro, castellano, EUR y formato es-ES.

**Fuera del MVP:** códigos de barras, Open Food Facts, OCR de tickets, notificaciones push, gestión de sobras, IA, n8n/Ollama, varios idiomas, varias monedas, plantillas de menú con nombre, división de un lote entre ubicaciones y edición sin conexión.

## 3. Conceptos

| Término | Definición |
|---|---|
| **Producto** | Entrada del catálogo del hogar ("Tomate triturado"). No es existencia física. |
| **Lote** | Existencia física de un producto, con cantidad, ubicación, caducidad y coste. |
| **Movimiento** | Apunte inmutable que explica cada cambio de cantidad de un lote. |
| **Unidad base** | Unidad en la que se guarda todo el stock de un producto: g, ml o ud. |
| **Stock disponible** | Suma de los lotes no caducados. |
| **Stock proyectado** | Stock que quedará en una fecha si se preparan las comidas planificadas hasta entonces. |
| **Ingrediente al gusto** | Ingrediente sin cantidad (sal, pimienta). No genera compra ni consumo. |

## 4. Reglas de negocio

Son la parte crítica del producto. Cada una tendrá pruebas automáticas con su identificador.

### Stock

- **RN-01** Planificar, mover, copiar o cancelar una comida no modifica el stock.
- **RN-02** El stock de una comida se descuenta solo al confirmar que se ha preparado, una única vez.
- **RN-03** Ningún lote puede tener cantidad negativa.
- **RN-04** Se consume primero el lote que antes caduca. Los lotes sin fecha van al final y, a igualdad, sale antes el más antiguo.
- **RN-05** Los lotes caducados no cuentan como disponibles ni se consumen, salvo que la persona lo autorice en esa operación.
- **RN-06** Todo cambio de cantidad genera un movimiento con autor, fecha, tipo, cantidad y origen. Los movimientos no se editan ni se borran: un error se corrige con otro movimiento.
- **RN-07** La cantidad de un lote siempre es igual a la suma de sus movimientos.

### Unidades

- **RN-08** Se convierte automáticamente dentro de la misma magnitud (kg↔g, l↔ml, cucharada↔ml).
- **RN-09** Entre magnitudes distintas solo se convierte si el producto define la equivalencia (1 cebolla = 150 g; 1 ml de aceite = 0,92 g).
- **RN-10** No se puede guardar un ingrediente cuya unidad no sea convertible a la del producto. La app pide la equivalencia en ese momento, para que el problema no aparezca después en la compra.
- **RN-11** Cantidad necesaria = cantidad de la receta × comensales ÷ raciones de la receta. No se redondea en los cálculos intermedios.
- **RN-12** En la lista, los productos contados por unidades se redondean al entero superior (1,5 huevos → 2).

### Lista automática

- **RN-13** Las necesidades se acumulan por producto en todo el periodo y el stock se descuenta una sola vez.
- **RN-14** El cálculo recorre las comidas en orden cronológico **desde hoy**, aunque el periodo empiece más tarde. Así no se cuenta como disponible lo que ya se va a gastar antes.
- **RN-15** Un lote solo cubre comidas de fecha igual o anterior a su caducidad.
- **RN-16** Solo cuentan las comidas en estado «planificada». Las de días pasados sin confirmar se excluyen y se avisa de ellas.
- **RN-17** Los ingredientes opcionales se excluyen por defecto; se pueden incluir al generar.
- **RN-18** Reponer hasta el stock mínimo es una opción al generar. Se calcula sobre el stock proyectado al final del periodo.
- **RN-19** Regenerar una lista recalcula las líneas automáticas, no las duplica, y conserva las manuales y las ya marcadas.

### Compra

- **RN-20** Marcar un producto como comprado no modifica el stock.
- **RN-21** Confirmar la compra crea, en una sola transacción, la compra, sus líneas, los lotes y los movimientos de entrada. O se guarda todo o no se guarda nada.
- **RN-22** Una línea de la lista solo puede entrar en una compra, aunque dos personas confirmen a la vez.
- **RN-23** Repetir una operación con el mismo identificador devuelve el resultado original, sin efectos nuevos.
- **RN-24** Se puede confirmar una compra parcial. Lo no marcado sigue pendiente en la lista.
- **RN-25** El total del tique manda para el gasto. Si no coincide con la suma de las líneas, la diferencia aparece como «sin desglosar».

### Ejemplo de referencia para RN-13 a RN-15

Hoy es lunes. Hay 500 g de pollo que caducan el miércoles. Menú: martes 300 g, jueves 400 g.

| Periodo de la lista | Resultado | Motivo |
|---|---|---|
| Lunes a domingo | Comprar **400 g** | El martes usa 300 g; los 200 g restantes caducan antes del jueves |
| Jueves a domingo | Comprar **400 g** | El consumo del martes se tiene en cuenta aunque quede fuera del periodo |

Si el pollo caducara el viernes, en ambos casos habría que comprar **200 g**.

## 5. Requisitos y criterios de aceptación

### 5.1 Autenticación y hogares

| ID | Requisito | Criterios de aceptación |
|---|---|---|
| RF-101 | Acceso, cierre de sesión y recuperación de contraseña por correo. El registro está cerrado: las cuentas las crea la administración | Los errores no revelan si un correo está registrado. Al cerrar sesión se borran los datos guardados en el dispositivo. |
| RF-102 | Crear un hogar | Quien lo crea es propietario. Se generan ubicaciones, categorías y un catálogo básico. |
| RF-103 | Pertenecer a varios hogares | Hay selector de hogar activo. Al cambiar, no queda en pantalla ningún dato del anterior. |
| RF-104 | Invitar mediante enlace | Caduca a los 7 días, sirve una sola vez, se puede revocar y puede limitarse a un correo. |
| RF-105 | Roles | Se cumple la matriz de permisos. Un hogar siempre tiene al menos un propietario. |
| RF-106 | Preferencias alimentarias | Cada persona edita solo las suyas, por hogar: alergias, intolerancias, dieta y alimentos no deseados. Al planificar una receta con un alérgeno declarado aparece un aviso. |
| RF-107 | Separación entre hogares | Una persona ajena no puede leer ni escribir ningún dato, tampoco llamando directamente a la API. |
| RF-108 | Eliminar cuenta | Se borran los datos personales. El historial del hogar se conserva sin autor. |

**Matriz de permisos**

| Acción | Propietario | Miembro |
|---|:-:|:-:|
| Inventario, recetas, menú, listas y compras | Sí | Sí |
| Ver gasto y presupuesto | Sí | Sí |
| Modificar el presupuesto | Sí | No |
| Ajustes del hogar, invitaciones y miembros | Sí | No |
| Eliminar el hogar | Sí | No |
| Abandonar el hogar | Sí, si queda otro propietario | Sí |

### 5.2 Dashboard

| ID | Requisito | Criterios de aceptación |
|---|---|---|
| RF-201 | Resumen del día | Muestra comidas de hoy, productos disponibles, stock bajo, próximos a caducar, compra pendiente y gasto del mes. Cada tarjeta lleva a su módulo. |
| RF-202 | Sugerencias de recetas | Hasta 5 recetas, primero las que se pueden cocinar y, entre ellas, las que usan lo que antes caduca. |
| RF-203 | Estado inicial | Un hogar vacío ve pasos guiados en vez de ceros. |

«Próximo a caducar» significa 3 días o menos por defecto, configurable por hogar.

### 5.3 Calendario

| ID | Requisito | Criterios de aceptación |
|---|---|---|
| RF-301 | Vistas diaria, semanal y mensual | La semana empieza en lunes. En móvil se abre la vista diaria y en escritorio la semanal. |
| RF-302 | Planificar una comida | Desayuno, comida, merienda o cena, con receta o texto libre («Comemos fuera»), y número de comensales. Admite varias recetas en la misma franja. |
| RF-303 | Mover comidas | Arrastrando o desde un menú accesible por teclado. Las preparadas no se mueven. |
| RF-304 | Copiar un día o una semana | Las copias nacen como planificadas. Si el destino tiene comidas, se elige entre añadir y reemplazar las planificadas; las preparadas nunca se tocan. |
| RF-305 | Disponibilidad | Cada comida indica si está cubierta, parcialmente cubierta o sin cubrir, según RN-14 y RN-15. |
| RF-306 | Confirmar preparación | Antes de confirmar se ven y se pueden corregir las cantidades. Si falta stock, se avisa y hay que aceptar expresamente descontar solo lo disponible. |
| RF-307 | Deshacer preparación | Devuelve el stock a sus lotes con movimientos inversos y la comida vuelve a «planificada». |

```mermaid
stateDiagram-v2
  [*] --> Planificada
  Planificada --> Preparada: confirmar, descuenta stock
  Preparada --> Planificada: deshacer, devuelve stock
  Planificada --> Cancelada
  Cancelada --> Planificada
```

### 5.4 Inventario

| ID | Requisito | Criterios de aceptación |
|---|---|---|
| RF-401 | Gestionar productos | Crear, editar, archivar y buscar. Un producto con historial se archiva en lugar de borrarse. |
| RF-402 | Categorías y ubicaciones | Personalizables por hogar. Se crean despensa, nevera y congelador. |
| RF-403 | Lotes | Cantidad, unidad, ubicación, caducidad opcional y coste opcional. |
| RF-404 | Movimientos | Entrada, consumo, ajuste y desperdicio con motivo. Se rechaza lo que deje stock negativo. |
| RF-405 | Alertas | Stock bajo cuando lo disponible es menor que el mínimo. Avisos dentro de la app de lotes caducados y próximos a caducar. |
| RF-406 | Historial | Filtrable por producto, tipo, fecha y persona, con enlace a la comida o compra de origen. |
| RF-407 | Productos sin control de stock | Productos como el agua del grifo pueden excluirse del inventario; no generan necesidades automáticas. |

### 5.5 Recetario

| ID | Requisito | Criterios de aceptación |
|---|---|---|
| RF-501 | Gestionar recetas | Crear, editar, duplicar y eliminar. Si se ha usado en el calendario, se archiva y el historial sigue siendo legible. |
| RF-502 | Contenido | Foto, raciones, tiempos, ingredientes, pasos ordenables y etiquetas. |
| RF-503 | Ingredientes | Vinculados al catálogo, con creación rápida del producto sin salir del formulario. Pueden ser opcionales o al gusto. |
| RF-504 | Ajuste de raciones | Al cambiar los comensales, las cantidades se recalculan al instante sin modificar la receta. |
| RF-505 | Filtros y favoritos | Por etiqueta, tiempo, favorito y disponibilidad. Los favoritos son de cada persona. |
| RF-506 | Clasificación | «Puedes cocinarla», «Te faltan 1 o 2» y «Te faltan 3 o más». Usa el stock disponible e ignora opcionales y al gusto. |
| RF-507 | Fotos | JPEG, PNG o WebP. Se reducen en el dispositivo antes de subirse y solo las ve el hogar. |

### 5.6 Lista de la compra

| ID | Requisito | Criterios de aceptación |
|---|---|---|
| RF-601 | Listas manuales | Varias activas a la vez. Admiten productos del catálogo y texto libre. |
| RF-602 | Generación automática | Desde un periodo del calendario, cumpliendo RN-13 a RN-19. Cada línea muestra qué comidas la originan. |
| RF-603 | Agrupación | Por categorías de supermercado, en un orden configurable. |
| RF-604 | Tiempo real | Con conexión, un cambio de otro miembro aparece en menos de 2 segundos. Al recuperar la conexión, la lista se actualiza sola. |
| RF-605 | Datos reales | Se puede anotar cantidad, precio y caducidad reales de cada línea. |
| RF-606 | Confirmar compra | Pide supermercado, fecha y total, propone ubicación y caducidad y cumple RN-20 a RN-25. |
| RF-607 | Consulta sin conexión | La última lista abierta se puede leer sin conexión, con un aviso visible. Editar requiere conexión. |

### 5.7 Gestión económica

| ID | Requisito | Criterios de aceptación |
|---|---|---|
| RF-701 | Presupuesto mensual | Si un mes no tiene presupuesto propio, se aplica el último anterior. |
| RF-702 | Compras | Consulta por fecha y supermercado. También se puede registrar una compra sin lista. |
| RF-703 | Gasto | Semanal y mensual, comparado con el presupuesto y el periodo anterior. |
| RF-704 | Precios por producto | Evolución en €/kg, €/l o €/ud, comparable entre formatos y supermercados. |
| RF-705 | Gráficas | Evolución y distribución por categoría, con los mismos datos disponibles en una tabla. |
| RF-706 | Desperdicio | Cantidad y valor por mes, categoría y motivo. Lo que no tiene coste conocido se muestra como «sin valorar». |
| RF-707 | Corregir una compra | Se pueden corregir supermercado, fecha y precios. Las cantidades se corrigen con un ajuste de inventario. |

## 6. Requisitos no funcionales

| ID | Requisito | Verificación |
|---|---|---|
| RNF-01 | RLS en todas las tablas con datos privados | Una prueba falla si alguna tabla pública no la tiene |
| RNF-02 | Sin claves secretas en el frontend | Análisis del paquete generado en CI |
| RNF-03 | Accesibilidad WCAG 2.2 AA | axe en las pruebas e2e y revisión manual con teclado |
| RNF-04 | LCP inferior a 2,5 s en móvil 4G simulado | Lighthouse en CI |
| RNF-05 | JavaScript inicial de 250 kB comprimido como máximo | Presupuesto de tamaño en CI |
| RNF-06 | Instalable en Android, iOS y escritorio | Prueba manual en cada plataforma |
| RNF-07 | Dos últimas versiones de Chrome, Edge, Firefox y Safari | Playwright en Chromium, Firefox y WebKit |
| RNF-08 | Estados de carga, vacío y error en todas las pantallas con datos | Lista de comprobación de cada fase |
| RNF-09 | Todas las reglas RN probadas | Cada RN tiene al menos una prueba que la cita |

Las alergias son datos de salud. Por eso son opcionales, solo las ve el hogar en el que se declaran y se pueden borrar en cualquier momento.

## 7. Riesgos

| Riesgo | Mitigación |
|---|---|
| El inventario se aleja de la realidad y deja de usarse | Ajuste rápido de cantidad, corrección al cocinar y productos sin control de stock |
| Dar de alta productos resulta pesado | Catálogo inicial y creación rápida desde recetas y listas |
| Una política RLS incorrecta expone datos | Pruebas automáticas de acceso cruzado por tabla |
| El plan gratuito de Supabase pausa proyectos inactivos y no incluye copias de seguridad | Exportación programada y documentación para restaurar |
| El correo integrado de Supabase no sirve para producción | SMTP propio con plan gratuito, configurado antes de ofrecer la recuperación de contraseña a otras personas |

## 8. Decisiones aprobadas

Se aceptaron las cuatro propuestas el 28/12/2026.

| # | Pregunta | Decisión | Alternativa descartada |
|---|---|---|---|
| 1 | ¿Qué debe funcionar sin conexión en el supermercado? | Solo leer la lista | Marcar productos sin conexión y sincronizar después. Es más útil en tiendas sin cobertura, pero añade gestión de conflictos. |
| 2 | ¿Se puede confirmar una comida si falta stock? | Sí, con aviso y aceptación expresa | Bloquear hasta ajustar el inventario |
| 3 | ¿Dónde se desarrolla la base de datos? | Supabase local con Docker | Un proyecto de Supabase en la nube para desarrollo. Evita instalar Docker, pero las pruebas de base de datos solo se ejecutarían en CI. |
| 4 | ¿Quién modifica el presupuesto? | Solo propietarios | Cualquier miembro |
