# Roadmap

Estado: aprobado el 28/12/2026 · fase 0 completada · fase 1 completada y probada en staging con dos personas; correo aplazado (DT-14) · fase 2 completada · fase 3 completada · fase 4 completada · fase 5 completada · fase 6 terminada en local, pendiente de publicar · fase 7 en curso

Cada fase termina en algo desplegado y utilizable, y no empieza hasta que la anterior cumple sus criterios de salida. El tamaño es relativo, no una estimación de tiempo.

| Fase | Resultado | Tamaño | Requisitos |
|---|---|:-:|---|
| 0 | Base técnica desplegada | M | RNF-01, 02, 05 |
| 1 | Hogares compartidos y seguros | M | RF-101 a RF-108 |
| 2 | Despensa con trazabilidad | L | RF-401 a RF-407 |
| 3 | Recetario | M | RF-501 a RF-507 |
| 4 | Menú que descuenta stock | L | RF-301 a RF-307 |
| 5 | Lista automática y compra confirmada | L | RF-601 a RF-607, RF-702 |
| 6 | Control del gasto | M | RF-701, RF-703 a RF-707 |
| 7 | Dashboard, PWA y lanzamiento | M | RF-201 a RF-203, RNF-03, 04, 06 |

El ciclo completo funciona al terminar la **fase 5**. Es el momento de usar la app en un hogar real, antes de invertir en gráficas.

## Fase 0 · Base

- Preparar el equipo: Node.js, Git y Docker Desktop (con WSL 2). Hecho.
- Repositorio, Angular en modo estricto, Tailwind, ESLint con límites entre capas y Supabase local.
- Integración continua y despliegue en Cloudflare Pages.
- Tokens de diseño, temas, navegación y componentes básicos.
- Prueba de concepto de Signal Forms (DT-07).
- Guía de instalación, configuración y despliegue.

**Salida:** un cambio en `main` se publica solo tras superar la CI, y una persona nueva puede arrancar el proyecto siguiendo la guía.

**Necesito de ti:** cuentas de GitHub, Supabase y Cloudflare. Tú introduces las credenciales; yo indico dónde.

## Fase 1 · Autenticación y hogares

- Acceso y recuperación. Registro cerrado (DT-16).
- Hogares, miembros, invitaciones, roles y preferencias.
- Funciones de pertenencia, políticas y batería de pruebas RLS reutilizable en las demás fases.

**Salida:** dos personas comparten un hogar y las pruebas confirman que una tercera no accede a nada.

## Fase 2 · Inventario

- Unidades y conversiones, con casos compartidos entre SQL y TypeScript.
- Catálogo inicial, categorías, ubicaciones y productos. **Hecho, junto con las unidades.**
- Lotes, movimientos, consumo por caducidad, alertas e historial. **Hecho.**

**Salida:** RN-03 a RN-09 y RN-23 probadas, incluida la concurrencia.

## Fase 3 · Recetario

- Recetas, ingredientes, pasos, fotos, etiquetas y favoritos. **Hecho.**
- Ajuste de raciones y clasificación por disponibilidad. **Hecho.**

**Salida:** RN-10 y RN-11 probadas. Se crea una receta con foto desde el móvil sin salir del formulario.

## Fase 4 · Calendario

- Vistas, planificación, mover y copiar, avisos de alergias y archivado de recetas usadas. **Hecho.**
- Motor de necesidades y disponibilidad por comida. **Hecho.**
- Confirmar y deshacer preparación. **Hecho.**

**Salida:** RN-01, RN-02 y RN-14 a RN-16 probadas, incluido el ejemplo del pollo del PRD.

## Fase 5 · Lista de la compra

- Listas manuales y automáticas, agrupación y tiempo real. **Hecho.**
- Datos reales de cada línea, confirmación de compra e historial básico de compras. **Hecho.**
- Consulta sin conexión de la última lista abierta. **Hecho.**

**Salida:** RN-12, RN-13 y RN-17 a RN-25 probadas. Pasa el recorrido completo de receta a inventario.

**Punto de revisión:** uso real en un hogar durante unas dos semanas y ajuste de prioridades.

## Fase 6 · Economía

- Presupuesto, gasto semanal y mensual y sus gráficas. **Hecho.**
- Precios por producto y desperdicio. **Hecho.**
- Corrección de compras y registro de una compra sin lista (RF-702). **Hecho.**

**Salida:** los totales coinciden con las compras de origen en un juego de datos conocido.

## Fase 7 · Lanzamiento

- Dashboard completo, sugerencias y primeros pasos. **Hecho.**
- Instalación en Android, iOS y escritorio.
- Accesibilidad, rendimiento, revisión de seguridad y ensayo de restauración.

**Salida:** se cumplen todos los RNF y no quedan errores graves abiertos.

## Después del MVP

Orden sugerido, por utilidad y coste:

1. Marcar la compra sin conexión
2. Códigos de barras y Open Food Facts
3. Notificaciones push de caducidad
4. Sobras
5. OCR de tiques
6. Sugerencias inteligentes, n8n y Ollama

## Definición de terminado

- Criterios de aceptación cumplidos y pruebas en verde.
- Tablas nuevas con RLS, GRANT y pruebas de acceso cruzado.
- Estados de carga, vacío y error, en claro y oscuro, móvil y escritorio.
- Uso posible con teclado y sin errores de axe.
- Documentación y decisiones actualizadas.
