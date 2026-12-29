
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "budgets": {
                  Row: {
                    "amount": number,"household_id": string,"month": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"household_id": string,"month": string
                  }
                  Update: {
                    "amount"?: number,"household_id"?: string,"month"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budgets_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"household_invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"created_by": string | null,"email": string | null,"expires_at": string,"household_id": string,"id": string,"revoked_at": string | null,"token_hash": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"expires_at": string,"household_id": string,"id"?: string,"revoked_at"?: string | null,"token_hash": string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string | null,"expires_at"?: string,"household_id"?: string,"id"?: string,"revoked_at"?: string | null,"token_hash"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_invitations_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "household_invitations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "household_invitations_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"household_members": {
                  Row: {
                    "created_at": string,"household_id": string,"role": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id": string,"role": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string,"role"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "household_members_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "household_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"households": {
                  Row: {
                    "created_at": string,"expiry_warning_days": number,"id": string,"name": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expiry_warning_days"?: number,"id"?: string,"name": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"expiry_warning_days"?: number,"id"?: string,"name"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"idempotency_keys": {
                  Row: {
                    "created_at": string,"household_id": string,"key": string,"operation": string,"request_hash": string,"response": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id": string,"key": string,"operation": string,"request_hash": string,"response"?: Json | null
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string,"key"?: string,"operation"?: string,"request_hash"?: string,"response"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "idempotency_keys_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_lots": {
                  Row: {
                    "created_at": string,"expires_on": string | null,"household_id": string,"id": string,"location_id": string | null,"product_id": string,"quantity": number,"unit_cost": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_on"?: string | null,"household_id": string,"id"?: string,"location_id"?: string | null,"product_id": string,"quantity": number,"unit_cost"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"expires_on"?: string | null,"household_id"?: string,"id"?: string,"location_id"?: string | null,"product_id"?: string,"quantity"?: number,"unit_cost"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_lots_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_lots_household_id_location_id_fkey"
      columns: ["household_id","location_id"]
isOneToOne: false
      referencedRelation: "storage_locations"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "inventory_lots_household_id_product_id_fkey"
      columns: ["household_id","product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"inventory_movements": {
                  Row: {
                    "created_at": string,"created_by": string | null,"household_id": string,"id": string,"lot_id": string,"meal_plan_entry_id": string | null,"product_id": string,"purchase_item_id": string | null,"quantity_delta": number,"reason": string | null,"reverses_movement_id": string | null,"type": string,"unit_cost": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"household_id": string,"id"?: string,"lot_id": string,"meal_plan_entry_id"?: string | null,"product_id": string,"purchase_item_id"?: string | null,"quantity_delta": number,"reason"?: string | null,"reverses_movement_id"?: string | null,"type": string,"unit_cost"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"household_id"?: string,"id"?: string,"lot_id"?: string,"meal_plan_entry_id"?: string | null,"product_id"?: string,"purchase_item_id"?: string | null,"quantity_delta"?: number,"reason"?: string | null,"reverses_movement_id"?: string | null,"type"?: string,"unit_cost"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_household_id_lot_id_fkey"
      columns: ["household_id","lot_id"]
isOneToOne: false
      referencedRelation: "inventory_lots"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "inventory_movements_household_id_meal_plan_entry_id_fkey"
      columns: ["household_id","meal_plan_entry_id"]
isOneToOne: false
      referencedRelation: "meal_plan_entries"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "inventory_movements_household_id_product_id_fkey"
      columns: ["household_id","product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "inventory_movements_household_id_purchase_item_id_fkey"
      columns: ["household_id","purchase_item_id"]
isOneToOne: false
      referencedRelation: "product_prices"
      referencedColumns: ["household_id","purchase_item_id"]
    },{
      foreignKeyName: "inventory_movements_household_id_purchase_item_id_fkey"
      columns: ["household_id","purchase_item_id"]
isOneToOne: false
      referencedRelation: "purchase_items"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "inventory_movements_reverses_movement_id_fkey"
      columns: ["reverses_movement_id"]
isOneToOne: true
      referencedRelation: "inventory_movements"
      referencedColumns: ["id"]
    }
                  ]
                },"meal_plan_entries": {
                  Row: {
                    "created_at": string,"created_by": string | null,"entry_date": string,"household_id": string,"id": string,"meal_type": string,"prepared_at": string | null,"prepared_by": string | null,"recipe_id": string | null,"servings": number,"status": string,"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"entry_date": string,"household_id": string,"id"?: string,"meal_type": string,"prepared_at"?: string | null,"prepared_by"?: string | null,"recipe_id"?: string | null,"servings": number,"status"?: string,"title"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"entry_date"?: string,"household_id"?: string,"id"?: string,"meal_type"?: string,"prepared_at"?: string | null,"prepared_by"?: string | null,"recipe_id"?: string | null,"servings"?: number,"status"?: string,"title"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_plan_entries_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_plan_entries_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_plan_entries_household_id_recipe_id_fkey"
      columns: ["household_id","recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "meal_plan_entries_prepared_by_fkey"
      columns: ["prepared_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"product_categories": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"household_id": string,"id": string,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"household_id": string,"id"?: string,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"household_id"?: string,"id"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_categories_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "allergens": (string)[],"archived_at": string | null,"base_unit_code": string,"category_id": string | null,"created_at": string,"default_location_id": string | null,"default_shelf_life_days": number | null,"density_g_per_ml": number | null,"display_unit_code": string,"household_id": string,"id": string,"min_stock": number,"name": string,"tracks_inventory": boolean,"unit_weight_g": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allergens"?: (string)[],"archived_at"?: string | null,"base_unit_code": string,"category_id"?: string | null,"created_at"?: string,"default_location_id"?: string | null,"default_shelf_life_days"?: number | null,"density_g_per_ml"?: number | null,"display_unit_code": string,"household_id": string,"id"?: string,"min_stock"?: number,"name": string,"tracks_inventory"?: boolean,"unit_weight_g"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "allergens"?: (string)[],"archived_at"?: string | null,"base_unit_code"?: string,"category_id"?: string | null,"created_at"?: string,"default_location_id"?: string | null,"default_shelf_life_days"?: number | null,"density_g_per_ml"?: number | null,"display_unit_code"?: string,"household_id"?: string,"id"?: string,"min_stock"?: number,"name"?: string,"tracks_inventory"?: boolean,"unit_weight_g"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_base_unit_code_fkey"
      columns: ["base_unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "products_display_unit_code_fkey"
      columns: ["display_unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "products_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "products_household_id_default_location_id_fkey"
      columns: ["household_id","default_location_id"]
isOneToOne: false
      referencedRelation: "storage_locations"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "products_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string,"last_household_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"id": string,"last_household_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string,"last_household_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_last_household_id_fkey"
      columns: ["last_household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_items": {
                  Row: {
                    "base_quantity": number | null,"category_id": string | null,"description": string | null,"household_id": string,"id": string,"line_total": number | null,"product_id": string | null,"purchase_id": string,"quantity": number | null,"shopping_list_item_id": string | null,"unit_code": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "base_quantity"?: number | null,"category_id"?: string | null,"description"?: string | null,"household_id": string,"id"?: string,"line_total"?: number | null,"product_id"?: string | null,"purchase_id": string,"quantity"?: number | null,"shopping_list_item_id"?: string | null,"unit_code"?: string | null
                  }
                  Update: {
                    "base_quantity"?: number | null,"category_id"?: string | null,"description"?: string | null,"household_id"?: string,"id"?: string,"line_total"?: number | null,"product_id"?: string | null,"purchase_id"?: string,"quantity"?: number | null,"shopping_list_item_id"?: string | null,"unit_code"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_items_household_id_category_id_fkey"
      columns: ["household_id","category_id"]
isOneToOne: false
      referencedRelation: "product_categories"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "purchase_items_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_items_household_id_product_id_fkey"
      columns: ["household_id","product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "purchase_items_household_id_purchase_id_fkey"
      columns: ["household_id","purchase_id"]
isOneToOne: false
      referencedRelation: "purchases"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "purchase_items_household_id_shopping_list_item_id_fkey"
      columns: ["household_id","shopping_list_item_id"]
isOneToOne: false
      referencedRelation: "shopping_list_items"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "purchase_items_unit_code_fkey"
      columns: ["unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"purchases": {
                  Row: {
                    "created_at": string,"created_by": string | null,"household_id": string,"id": string,"purchased_on": string,"shopping_list_id": string | null,"store_name": string | null,"total_amount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"household_id": string,"id"?: string,"purchased_on": string,"shopping_list_id"?: string | null,"store_name"?: string | null,"total_amount": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"household_id"?: string,"id"?: string,"purchased_on"?: string,"shopping_list_id"?: string | null,"store_name"?: string | null,"total_amount"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchases_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchases_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchases_household_id_shopping_list_id_fkey"
      columns: ["household_id","shopping_list_id"]
isOneToOne: false
      referencedRelation: "shopping_lists"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"recipe_favorites": {
                  Row: {
                    "created_at": string,"household_id": string,"recipe_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id": string,"recipe_id": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string,"recipe_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_favorites_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_favorites_household_id_recipe_id_fkey"
      columns: ["household_id","recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "recipe_favorites_household_id_user_id_fkey"
      columns: ["household_id","user_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","user_id"]
    }
                  ]
                },"recipe_ingredients": {
                  Row: {
                    "created_at": string,"household_id": string,"id": string,"is_optional": boolean,"note": string | null,"position": number,"product_id": string,"quantity": number | null,"recipe_id": string,"unit_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"household_id": string,"id"?: string,"is_optional"?: boolean,"note"?: string | null,"position": number,"product_id": string,"quantity"?: number | null,"recipe_id": string,"unit_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"household_id"?: string,"id"?: string,"is_optional"?: boolean,"note"?: string | null,"position"?: number,"product_id"?: string,"quantity"?: number | null,"recipe_id"?: string,"unit_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_ingredients_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_household_id_product_id_fkey"
      columns: ["household_id","product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "recipe_ingredients_household_id_recipe_id_fkey"
      columns: ["household_id","recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "recipe_ingredients_unit_code_fkey"
      columns: ["unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"recipe_steps": {
                  Row: {
                    "created_at": string,"duration_minutes": number | null,"household_id": string,"id": string,"instruction": string,"position": number,"recipe_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"duration_minutes"?: number | null,"household_id": string,"id"?: string,"instruction": string,"position": number,"recipe_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"duration_minutes"?: number | null,"household_id"?: string,"id"?: string,"instruction"?: string,"position"?: number,"recipe_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_steps_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_steps_household_id_recipe_id_fkey"
      columns: ["household_id","recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["household_id","id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "archived_at": string | null,"cook_minutes": number | null,"created_at": string,"created_by": string | null,"description": string | null,"household_id": string,"id": string,"photo_path": string | null,"prep_minutes": number | null,"servings": number,"tags": (string)[],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"cook_minutes"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"household_id": string,"id"?: string,"photo_path"?: string | null,"prep_minutes"?: number | null,"servings": number,"tags"?: (string)[],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"cook_minutes"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"household_id"?: string,"id"?: string,"photo_path"?: string | null,"prep_minutes"?: number | null,"servings"?: number,"tags"?: (string)[],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_list_items": {
                  Row: {
                    "actual_price": number | null,"actual_quantity": number | null,"actual_unit_code": string | null,"checked_at": string | null,"checked_by": string | null,"created_at": string,"description": string | null,"expires_on": string | null,"household_id": string,"id": string,"is_checked": boolean,"needed_for": NonNullable<Json>,"needed_quantity": number | null,"product_id": string | null,"purchased_at": string | null,"shopping_list_id": string,"source": string,"unit_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_price"?: number | null,"actual_quantity"?: number | null,"actual_unit_code"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"description"?: string | null,"expires_on"?: string | null,"household_id": string,"id"?: string,"is_checked"?: boolean,"needed_for"?: NonNullable<Json>,"needed_quantity"?: number | null,"product_id"?: string | null,"purchased_at"?: string | null,"shopping_list_id": string,"source"?: string,"unit_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "actual_price"?: number | null,"actual_quantity"?: number | null,"actual_unit_code"?: string | null,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"description"?: string | null,"expires_on"?: string | null,"household_id"?: string,"id"?: string,"is_checked"?: boolean,"needed_for"?: NonNullable<Json>,"needed_quantity"?: number | null,"product_id"?: string | null,"purchased_at"?: string | null,"shopping_list_id"?: string,"source"?: string,"unit_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_list_items_actual_unit_code_fkey"
      columns: ["actual_unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    },{
      foreignKeyName: "shopping_list_items_checked_by_fkey"
      columns: ["checked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_list_items_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_list_items_household_id_product_id_fkey"
      columns: ["household_id","product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "shopping_list_items_household_id_shopping_list_id_fkey"
      columns: ["household_id","shopping_list_id"]
isOneToOne: false
      referencedRelation: "shopping_lists"
      referencedColumns: ["household_id","id"]
    },{
      foreignKeyName: "shopping_list_items_unit_code_fkey"
      columns: ["unit_code"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["code"]
    }
                  ]
                },"shopping_lists": {
                  Row: {
                    "created_at": string,"created_by": string | null,"generated_at": string | null,"household_id": string,"id": string,"include_min_stock": boolean,"include_optional": boolean,"name": string,"period_from": string | null,"period_to": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"generated_at"?: string | null,"household_id": string,"id"?: string,"include_min_stock"?: boolean,"include_optional"?: boolean,"name": string,"period_from"?: string | null,"period_to"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"generated_at"?: string | null,"household_id"?: string,"id"?: string,"include_min_stock"?: boolean,"include_optional"?: boolean,"name"?: string,"period_from"?: string | null,"period_to"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_lists_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_lists_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"storage_locations": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"household_id": string,"id": string,"kind": string,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"household_id": string,"id"?: string,"kind": string,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"household_id"?: string,"id"?: string,"kind"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "storage_locations_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    }
                  ]
                },"units": {
                  Row: {
                    "code": string,"dimension": string,"name": string,"to_base_factor": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"dimension": string,"name": string,"to_base_factor": number
                  }
                  Update: {
                    "code"?: string,"dimension"?: string,"name"?: string,"to_base_factor"?: number
                  }
                  Relationships: [
                    
                  ]
                },"user_food_preferences": {
                  Row: {
                    "allergen_code": string | null,"created_at": string,"household_id": string,"id": string,"kind": string,"updated_at": string,"user_id": string,"value": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allergen_code"?: string | null,"created_at"?: string,"household_id": string,"id"?: string,"kind": string,"updated_at"?: string,"user_id"?: string,"value"?: string | null
                  }
                  Update: {
                    "allergen_code"?: string | null,"created_at"?: string,"household_id"?: string,"id"?: string,"kind"?: string,"updated_at"?: string,"user_id"?: string,"value"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_food_preferences_household_id_user_id_fkey"
      columns: ["household_id","user_id"]
isOneToOne: false
      referencedRelation: "household_members"
      referencedColumns: ["household_id","user_id"]
    }
                  ]
                }
          }
          Views: {
            "product_prices": {
                  Row: {
                    "household_id": string,"product_id": string | null,"purchase_id": string,"purchase_item_id": string,"purchased_on": string,"recency": number | null,"store_name": string | null,"unit_price": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "purchase_items_household_id_fkey"
      columns: ["household_id"]
isOneToOne: false
      referencedRelation: "households"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_items_household_id_product_id_fkey"
      columns: ["household_id","product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["household_id","id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"add_stock":
{ Args: { "p_expires_on"?: string,"p_key": string,"p_location_id"?: string,"p_product_id": string,"p_quantity": number,"p_total_cost"?: number,"p_unit_code": string }; Returns: Json
                           },
"adjust_lot":
{ Args: { "p_key": string,"p_lot_id": string,"p_quantity": number,"p_reason"?: string,"p_unit_code": string }; Returns: Json
                           },
"change_member_role":
{ Args: { "p_household_id": string,"p_role": string,"p_user_id": string }; Returns: undefined
                           },
"confirm_purchase":
{ Args: { "p_items": Json,"p_key": string,"p_list_id": string,"p_purchased_on": string,"p_store_name": string,"p_total": number }; Returns: Json
                           },
"consume_stock":
{ Args: { "p_include_expired"?: boolean,"p_key": string,"p_lot_id"?: string,"p_product_id": string,"p_quantity": number,"p_reason"?: string,"p_type"?: string,"p_unit_code": string }; Returns: Json
                           },
"copy_meal_plan":
{ Args: { "p_days": number,"p_from": string,"p_household_id": string,"p_key": string,"p_replace"?: boolean,"p_to": string }; Returns: Json
                           },
"create_household":
{ Args: { "p_name": string }; Returns: string
                           },
"create_invitation":
{ Args: { "p_email"?: string,"p_household_id": string }; Returns: {
              "expires_at": string,"invitation_id": string,"token": string
            }[]
                           },
"delete_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"generate_shopping_list":
{ Args: { "p_from": string,"p_household_id": string,"p_include_min_stock"?: boolean,"p_include_optional"?: boolean,"p_list_id": string,"p_name": string,"p_to": string }; Returns: undefined
                           },
"leave_household":
{ Args: { "p_household_id": string }; Returns: undefined
                           },
"meal_availability":
{ Args: { "p_from": string,"p_household_id": string,"p_to": string }; Returns: {
              "entry_id": string,"missing": number,"needed": number,"product_id": string
            }[]
                           },
"prepare_meal":
{ Args: { "p_allow_partial"?: boolean,"p_entry_id": string,"p_items": Json,"p_key": string }; Returns: Json
                           },
"preview_invitation":
{ Args: { "p_token": string }; Returns: {
              "already_member": boolean,"household_name": string
            }[]
                           },
"register_purchase":
{ Args: { "p_household_id": string,"p_items": Json,"p_key": string,"p_purchased_on": string,"p_store_name": string,"p_total": number }; Returns: Json
                           },
"remove_member":
{ Args: { "p_household_id": string,"p_user_id": string }; Returns: undefined
                           },
"reorder_categories":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"reorder_locations":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"revert_meal_preparation":
{ Args: { "p_entry_id": string,"p_key": string }; Returns: Json
                           },
"revoke_invitation":
{ Args: { "p_invitation_id": string }; Returns: undefined
                           },
"save_recipe":
{ Args: { "p_data": Json,"p_household_id": string,"p_id": string }; Returns: undefined
                           },
"spending_by_category":
{ Args: { "p_from": string,"p_household_id": string,"p_to": string }; Returns: {
              "category_id": string,"name": string,"total": number
            }[]
                           },
"spending_by_day":
{ Args: { "p_from": string,"p_household_id": string,"p_to": string }; Returns: {
              "day": string,"total": number
            }[]
                           },
"update_lot_details":
{ Args: { "p_expires_on"?: string,"p_location_id"?: string,"p_lot_id": string }; Returns: undefined
                           },
"update_purchase":
{ Args: { "p_prices": Json,"p_purchase_id": string,"p_purchased_on": string,"p_store_name": string,"p_total": number }; Returns: undefined
                           },
"waste_by_month":
{ Args: { "p_from": string,"p_household_id": string,"p_to": string }; Returns: {
              "category_name": string,"display_unit_code": string,"month": string,"product_id": string,"product_name": string,"quantity": number,"reason": string,"unvalued_quantity": number,"value": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
