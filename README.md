# MiDespensa

Aplicación web para planificar comidas y gestionar la despensa, las recetas, la compra y el gasto de un hogar.

**Estado:** fase 6 terminada en local, pendiente de publicar. Hay hogares compartidos, despensa con lotes y caducidades, recetario, calendario de comidas que descuenta existencias al prepararlas y listas de la compra en directo que, al confirmar la compra, llenan la despensa, y la última lista abierta se puede leer sin conexión. El módulo de gastos compara lo gastado con el presupuesto, los precios de cada producto y lo que se tira. Una compra se puede registrar sin lista y corregir después. La fase 7 ha empezado por el panel de inicio, que resume el día y sugiere recetas.

```powershell
npm ci
npm start
```

| Documento | Contenido |
|---|---|
| [PRD](docs/01-prd.md) | Alcance, reglas de negocio, criterios de aceptación y decisiones aprobadas |
| [Arquitectura](docs/02-arquitectura.md) | Capas, carpetas, transacciones, seguridad, pruebas y despliegue |
| [Modelo de datos](docs/03-modelo-datos.md) | Diagrama entidad-relación, tablas, índices y políticas |
| [Decisiones técnicas](docs/04-decisiones-tecnicas.md) | Versiones y alternativas valoradas |
| [Roadmap](docs/05-roadmap.md) | Fases y criterios de salida |
| [Guía de desarrollo](docs/06-guia-desarrollo.md) | Instalación, configuración, pruebas y despliegue |


