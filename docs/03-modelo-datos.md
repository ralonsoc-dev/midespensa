# Modelo de datos

Estado: aprobado el 28/12/2026

## 1. Diagrama entidad-relación

Se muestran las claves y los campos que explican las relaciones. El detalle está en la sección 3. Para no saturarlo, el diagrama omite `idempotency_keys` y las relaciones de autoría con `profiles`.

```mermaid
erDiagram
  profiles ||--o{ household_members : "pertenece"
  households ||--|{ household_members : "tiene"
  households ||--o{ household_invitations : "invita"
  household_members ||--o{ user_food_preferences : "declara"
  households ||--o{ product_categories : "define"
  households ||--o{ storage_locations : "define"
  households ||--o{ products : "cataloga"
  households ||--o{ recipes : "guarda"
  households ||--o{ meal_plan_entries : "planifica"
  households ||--o{ shopping_lists : "comparte"
  households ||--o{ purchases : "realiza"
  households ||--o{ budgets : "fija"
  product_categories |o--o{ products : "clasifica"
  units ||--o{ products : "unidad base"
  units ||--o{ recipe_ingredients : "mide"
  products ||--o{ inventory_lots : "existe en"
  storage_locations ||--o{ inventory_lots : "ubica"
  inventory_lots ||--|{ inventory_movements : "registra"
  recipes ||--o{ recipe_ingredients : "requiere"
  products ||--o{ recipe_ingredients : "se usa en"
  recipes ||--o{ recipe_steps : "se prepara con"
  recipes ||--o{ recipe_favorites : "es favorita"
  household_members ||--o{ recipe_favorites : "marca"
  recipes |o--o{ meal_plan_entries : "se cocina en"
  meal_plan_entries |o--o{ inventory_movements : "consume"
  shopping_lists ||--o{ shopping_list_items : "contiene"
  products |o--o{ shopping_list_items : "se pide en"
  shopping_lists |o--o{ purchases : "origina"
  purchases ||--|{ purchase_items : "incluye"
  products |o--o{ purchase_items : "se compra en"
  shopping_list_items |o--o| purchase_items : "se convierte en"
  purchase_items |o--o| inventory_movements : "genera"

  profiles {
    uuid id PK
    text display_name
  }
  households {
    uuid id PK
    text name
    text timezone
  }
  household_members {
    uuid household_id PK
    uuid user_id PK
    text role
  }
  household_invitations {
    uuid id PK
    uuid household_id FK
    text token_hash UK
    timestamptz expires_at
  }
  user_food_preferences {
    uuid id PK
    uuid household_id FK
    uuid user_id FK
    text kind
  }
  units {
    text code PK
    text dimension
    numeric to_base_factor
  }
  product_categories {
    uuid id PK
    uuid household_id FK
    int sort_order
  }
  storage_locations {
    uuid id PK
    uuid household_id FK
    text kind
  }
  products {
    uuid id PK
    uuid household_id FK
    uuid category_id FK
    text base_unit_code FK
    numeric min_stock
  }
  inventory_lots {
    uuid id PK
    uuid product_id FK
    uuid location_id FK
    numeric quantity
    date expires_on
  }
  inventory_movements {
    uuid id PK
    uuid lot_id FK
    uuid meal_plan_entry_id FK
    text type
    numeric quantity_delta
  }
  recipes {
    uuid id PK
    uuid household_id FK
    int servings
    text_array tags
  }
  recipe_ingredients {
    uuid id PK
    uuid recipe_id FK
    uuid product_id FK
    numeric quantity
    boolean is_optional
  }
  recipe_steps {
    uuid id PK
    uuid recipe_id FK
    int position
  }
  recipe_favorites {
    uuid recipe_id PK
    uuid user_id PK
  }
  meal_plan_entries {
    uuid id PK
    uuid household_id FK
    uuid recipe_id FK
    date entry_date
    text meal_type
    text status
  }
  shopping_lists {
    uuid id PK
    uuid household_id FK
    text status
    date period_from
    date period_to
  }
  shopping_list_items {
    uuid id PK
    uuid shopping_list_id FK
    uuid product_id FK
    text source
    numeric needed_quantity
    boolean is_checked
  }
  purchases {
    uuid id PK
    uuid household_id FK
    uuid shopping_list_id FK
    date purchased_on
    numeric total_amount
  }
  purchase_items {
    uuid id PK
    uuid purchase_id FK
    uuid product_id FK
    uuid shopping_list_item_id FK
    numeric quantity
    numeric line_total
  }
  budgets {
    uuid household_id PK
    date month PK
    numeric amount
  }
```

## 2. Convenciones

- Claves primarias UUID generadas por la base de datos. Excepciones: `units`, que es una tabla de referencia con código de texto, y las tablas de unión `household_members` y `recipe_favorites`, que usan la combinación de sus claves.
- `created_at` y `updated_at` en `timestamptz`, este último mantenido por un trigger. Los movimientos y las claves de idempotencia solo tienen `created_at` porque son inmutables.
- **`household_id` está en todas las tablas del hogar, también en las hijas.** Simplifica las políticas RLS y permite claves foráneas compuestas `(household_id, x_id)`. El diagrama y las tablas siguientes no lo repiten.
- Cantidades en `numeric(14,3)`, importes en `numeric(12,2)` y coste por unidad base en `numeric(14,6)`. Nunca coma flotante.
- Las fechas de calendario y caducidad son `date`. «Hoy» se calcula con la zona horaria del hogar (`Europe/Madrid` por defecto).
- Los estados son `text` con `CHECK`, más fáciles de ampliar en una migración que un `enum`.
- Las referencias a la persona autora quedan a `NULL` si elimina su cuenta.

## 3. Tablas

### Personas y hogares

| Tabla | Campos propios | Restricciones |
|---|---|---|
| `profiles` | `id` (= `auth.users.id`), `display_name`, `last_household_id` | Se crea con un trigger al registrarse |
| `households` | `name`, `timezone`, `expiry_warning_days` | Nombre no vacío; días entre 0 y 60 |
| `household_members` | `user_id`, `role` (`owner`, `member`) | PK `(household_id, user_id)`; al menos un propietario |
| `household_invitations` | `token_hash`, `email` opcional, `expires_at`, `accepted_at`, `accepted_by`, `revoked_at`, `created_by` | `token_hash` único |
| `user_food_preferences` | `user_id`, `kind` (`allergy`, `intolerance`, `diet`, `dislike`), `allergen_code`, `value`; los avisos del calendario comparan `allergen_code` con los alérgenos de los productos | Exactamente uno de los que describen el contenido; se borra al salir del hogar |

### Catálogo e inventario

| Tabla | Campos propios | Restricciones |
|---|---|---|
| `units` | `code`, `name`, `dimension` (`mass`, `volume`, `count`), `to_base_factor` | Solo lectura; factor > 0 |
| `product_categories` | `name`, `sort_order`, `archived_at` | Nombre único entre las activas del hogar, sin distinguir mayúsculas |
| `storage_locations` | `name`, `kind` (`pantry`, `fridge`, `freezer`, `other`), `sort_order`, `archived_at` | Nombre único entre las activas del hogar |
| `products` | `name`, `category_id`, `base_unit_code`, `display_unit_code`, `min_stock`, `tracks_inventory`, `unit_weight_g`, `density_g_per_ml`, `allergens`, `default_location_id`, `default_shelf_life_days`, `archived_at` | Nombre único entre los activos; `min_stock >= 0`; la unidad base no cambia si hay historial o recetas |
| `inventory_lots` | `product_id`, `location_id`, `quantity`, `expires_on`, `unit_cost` | `quantity >= 0` |
| `inventory_movements` | `product_id`, `lot_id`, `type` (`entry`, `consumption`, `adjustment`, `waste`), `quantity_delta`, `unit_cost`, `reason`, `meal_plan_entry_id`, `purchase_item_id`, `reverses_movement_id`, `created_by` | Delta distinto de 0 y con signo coherente con el tipo; `reverses_movement_id` único |

`unit_weight_g` y `density_g_per_ml` son las equivalencias de RN-09.

Los 14 alérgenos de declaración obligatoria en la UE se guardan como códigos en `allergens`.

`purchase_item_id` enlaza la entrada con la línea de compra que la originó. `meal_plan_entry_id` queda vacío si la comida se quita del menú después de deshacerla.

En el desperdicio, `reason` es un código: `expired`, `spoiled`, `not_liked` u `other`. En el resto es texto libre y opcional.

Un producto con existencias no se puede archivar ni excluir del control de stock.

Un movimiento inverso conserva el tipo del original, con signo contrario. Así, el consumo y el desperdicio netos se obtienen sumando por tipo. Por eso la comprobación del signo solo se aplica cuando `reverses_movement_id` es nulo.

### Recetas y menú

| Tabla | Campos propios | Restricciones |
|---|---|---|
| `recipes` | `title`, `description`, `photo_path`, `servings`, `prep_minutes`, `cook_minutes`, `tags`, `archived_at`, `created_by` | `servings > 0`; tiempos ≥ 0; la foto está en la carpeta de la receta; se archiva si está en el menú |
| `recipe_ingredients` | `recipe_id`, `product_id`, `quantity`, `unit_code`, `is_optional`, `note`, `position` | Cantidad y unidad ambas nulas (al gusto) o ambas informadas y > 0; unidad convertible |
| `recipe_steps` | `recipe_id`, `position`, `instruction`, `duration_minutes` | Posición única por receta |
| `recipe_favorites` | `recipe_id`, `user_id` | PK compuesta |
| `meal_plan_entries` | `entry_date`, `meal_type` (`breakfast`, `lunch`, `snack`, `dinner`), `recipe_id`, `title`, `servings`, `status` (`planned`, `prepared`, `cancelled`), `prepared_at`, `prepared_by`, `created_by` | Receta o título, nunca ambos; `servings > 0`; `prepared_at` informado solo si está preparada; impide borrar su receta |

La semana no se guarda: se calcula a partir de la fecha (DT-17).

### Compra y economía

| Tabla | Campos propios | Restricciones |
|---|---|---|
| `shopping_lists` | `name`, `status` (`active`, `archived`), `period_from`, `period_to`, `include_optional`, `include_min_stock`, `generated_at`, `created_by` | Ambas fechas o ninguna; `period_from <= period_to` |
| `shopping_list_items` | `product_id`, `description`, `source` (`manual`, `auto`), `needed_quantity`, `unit_code`, `needed_for` (jsonb), `is_checked`, `checked_by`, `checked_at`, `actual_quantity`, `actual_unit_code`, `actual_price`, `expires_on`, `purchased_at` | Producto o descripción; una línea automática sin marcar por producto y lista; cantidad y unidad reales, ambas o ninguna; no se edita ni se borra tras comprarse |
| `purchases` | `shopping_list_id`, `store_name`, `purchased_on`, `total_amount`, `created_by` | Importe ≥ 0 |
| `purchase_items` | `purchase_id`, `product_id`, `description`, `category_id`, `shopping_list_item_id`, `quantity`, `unit_code`, `base_quantity`, `line_total` | `shopping_list_item_id` único; cantidades > 0; importe ≥ 0 |
| `budgets` | `month`, `amount` | Único por hogar y mes; día 1; importe ≥ 0 |

- Un presupuesto vale también para los meses siguientes hasta que haya otro. La clave primaria es el hogar y el mes.
- `needed_for` guarda fecha, franja y título de las comidas que originan la línea, y se rehace al regenerar. Todo nulo significa reponer el mínimo.
- Al regenerar, lo automático ya marcado se conserva y se resta: si hace falta más, se añade otra línea con la diferencia. Lo añadido a mano no se resta, porque puede ser para otra cosa.
- `actual_price` y `line_total` son de la línea entera, no de cada unidad.
- Al comprar lo último que quedaba pendiente, la lista se archiva sola. Una lista con compras no se puede eliminar.
- En `purchase_items` hay producto o descripción, nunca ambos. El texto libre y los productos sin control de existencias se registran en la compra, pero no crean lote.
- `category_id` se copia en la compra para que recategorizar un producto no altere las estadísticas pasadas.
- `line_total` puede ser nulo si no se conoce el precio.
- El historial de precios es `line_total / base_quantity`; no necesita tabla propia.

### Soporte

| Tabla | Campos propios | Restricciones |
|---|---|---|
| `idempotency_keys` | `key`, `operation`, `request_hash`, `response` | PK `(household_id, key)`; sin acceso para clientes; se limpia a los 30 días |

## 4. Índices principales

Además de los de claves primarias y únicas:

| Índice | Uso |
|---|---|
| `household_members (user_id)` | Hogares de una persona y RLS |
| `products (household_id, category_id) WHERE archived_at IS NULL` | Catálogo |
| `inventory_lots (household_id, product_id, expires_on NULLS LAST, created_at) WHERE quantity > 0` | Consumo por caducidad y stock |
| `inventory_lots (household_id, expires_on) WHERE quantity > 0` | Alertas |
| `inventory_movements (household_id, product_id, created_at DESC)` | Historial |
| `inventory_movements (household_id, type, created_at)` | Desperdicio |
| `inventory_movements (meal_plan_entry_id)` | Deshacer una preparación |
| `recipes USING gin (tags)` | Filtros |
| `recipe_ingredients (product_id)` | Recetas que usan un producto |
| `meal_plan_entries (household_id, entry_date)` | Calendario y necesidades |
| `shopping_list_items (shopping_list_id) WHERE purchased_at IS NULL` | Lista activa |
| `purchases (household_id, purchased_on DESC)` | Gasto |
| `purchase_items (household_id, product_id)` | Precios |

Las claves foráneas restantes también llevan índice.

## 5. Políticas de acceso

| Tablas | Leer | Escribir |
|---|---|---|
| `profiles` | Uno mismo y quienes comparten hogar | Uno mismo |
| `households` | Miembros | Propietarios; se crea por función |
| `household_members` | Miembros | Solo por función |
| `household_invitations` | Propietarios, sin el hash | Solo por función |
| `user_food_preferences` | Miembros del hogar | La propia persona |
| `units` | Personas autenticadas | Nadie |
| Categorías, ubicaciones y productos | Miembros | Miembros |
| Recetas, ingredientes y pasos | Miembros | Solo por función; las recetas sí se borran y archivan directamente |
| Menú, listas y líneas | Miembros | Miembros |
| `recipe_favorites` | La propia persona | La propia persona |
| Lotes, movimientos, compras y líneas de compra | Miembros | Solo por función |
| `budgets` | Miembros | Propietarios |
| `idempotency_keys` | Nadie | Solo por función |

Dos matices que las políticas no resuelven por sí solas y que cubren triggers o permisos por columna:

- `meal_plan_entries.status` no puede pasar a `prepared` ni salir de ese estado con una actualización directa. Tampoco se puede modificar ni borrar una comida preparada.
- `shopping_list_items.purchased_at` solo lo escribe `confirm_purchase`.

## 6. Borrado

| Elemento | Comportamiento |
|---|---|
| Producto, receta, categoría o ubicación en uso | Se archiva |
| Lote | Nunca se borra; queda a cero |
| Lista con compras | Se archiva |
| Hogar | Se borra con todo su contenido, previa confirmación escribiendo el nombre |
| Cuenta | Se borran perfil, preferencias y favoritos. Si es la única persona propietaria de un hogar, antes debe transferirlo o eliminarlo |

## 7. Datos iniciales de un hogar

- **Ubicaciones:** Despensa, Nevera y Congelador.
- **Categorías:** Frutas y verduras, Carnes, Pescados, Lácteos y huevos, Panadería, Despensa, Congelados, Bebidas, Limpieza e higiene, y Otros.
- **Catálogo:** unos 80 productos habituales con categoría, unidad, equivalencias y alérgenos. No se crean existencias.
