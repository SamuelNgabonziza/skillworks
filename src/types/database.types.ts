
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
            "ai_requests_log": {
                  Row: {
                    "created_at": string,"id": number,"succeeded": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"succeeded": boolean,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"succeeded"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_requests_log_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"impact_records": {
                  Row: {
                    "actual_new_material_qty": number,"artisan_proceeds_ugx": number,"baseline_new_material_qty": number | null,"commission_rate": number,"commission_ugx": number,"comparable_conventional_price_ugx": number | null,"created_at": string,"customer_id": string,"customer_savings_ugx": number | null,"id": string,"is_demo": boolean,"material_breakdown": NonNullable<Json>,"material_totals": NonNullable<Json>,"new_material_reduction_pct": number | null,"new_material_reduction_qty": number | null,"order_id": string,"order_value_ugx": number,"product_category": Database["public"]['Enums']["product_category"] | null,"provenance": Database["public"]['Enums']["data_provenance"],"recovered_material_qty": number,"request_type": Database["public"]['Enums']["request_type"],"route": Database["public"]['Enums']["fulfilment_route"],"unit": Database["public"]['Enums']["material_unit"] | null,"workshop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actual_new_material_qty"?: number,"artisan_proceeds_ugx": number,"baseline_new_material_qty"?: number | null,"commission_rate": number,"commission_ugx": number,"comparable_conventional_price_ugx"?: number | null,"created_at"?: string,"customer_id": string,"customer_savings_ugx"?: number | null,"id"?: string,"is_demo"?: boolean,"material_breakdown"?: NonNullable<Json>,"material_totals"?: NonNullable<Json>,"new_material_reduction_pct"?: number | null,"new_material_reduction_qty"?: number | null,"order_id": string,"order_value_ugx": number,"product_category"?: Database["public"]['Enums']["product_category"] | null,"provenance"?: Database["public"]['Enums']["data_provenance"],"recovered_material_qty"?: number,"request_type": Database["public"]['Enums']["request_type"],"route": Database["public"]['Enums']["fulfilment_route"],"unit"?: Database["public"]['Enums']["material_unit"] | null,"workshop_id": string
                  }
                  Update: {
                    "actual_new_material_qty"?: number,"artisan_proceeds_ugx"?: number,"baseline_new_material_qty"?: number | null,"commission_rate"?: number,"commission_ugx"?: number,"comparable_conventional_price_ugx"?: number | null,"created_at"?: string,"customer_id"?: string,"customer_savings_ugx"?: number | null,"id"?: string,"is_demo"?: boolean,"material_breakdown"?: NonNullable<Json>,"material_totals"?: NonNullable<Json>,"new_material_reduction_pct"?: number | null,"new_material_reduction_qty"?: number | null,"order_id"?: string,"order_value_ugx"?: number,"product_category"?: Database["public"]['Enums']["product_category"] | null,"provenance"?: Database["public"]['Enums']["data_provenance"],"recovered_material_qty"?: number,"request_type"?: Database["public"]['Enums']["request_type"],"route"?: Database["public"]['Enums']["fulfilment_route"],"unit"?: Database["public"]['Enums']["material_unit"] | null,"workshop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "impact_records_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "impact_records_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "impact_records_workshop_id_fkey"
      columns: ["workshop_id"]
isOneToOne: false
      referencedRelation: "workshops"
      referencedColumns: ["id"]
    }
                  ]
                },"material_usage": {
                  Row: {
                    "condition": Database["public"]['Enums']["material_condition"],"created_at": string,"id": string,"material_id": string | null,"material_type": string,"order_id": string,"provenance": Database["public"]['Enums']["data_provenance"],"quantity_used": number,"recorded_by": string | null,"unit": Database["public"]['Enums']["material_unit"]
                  }
                  ComputedFields: never
                  Insert: {
                    "condition": Database["public"]['Enums']["material_condition"],"created_at"?: string,"id"?: string,"material_id"?: string | null,"material_type": string,"order_id": string,"provenance"?: Database["public"]['Enums']["data_provenance"],"quantity_used": number,"recorded_by"?: string | null,"unit": Database["public"]['Enums']["material_unit"]
                  }
                  Update: {
                    "condition"?: Database["public"]['Enums']["material_condition"],"created_at"?: string,"id"?: string,"material_id"?: string | null,"material_type"?: string,"order_id"?: string,"provenance"?: Database["public"]['Enums']["data_provenance"],"quantity_used"?: number,"recorded_by"?: string | null,"unit"?: Database["public"]['Enums']["material_unit"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "material_usage_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_usage_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "material_usage_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"materials": {
                  Row: {
                    "colour": string | null,"condition": Database["public"]['Enums']["material_condition"],"created_at": string,"id": string,"is_demo": boolean,"material_type": string,"name": string,"notes": string | null,"provenance": Database["public"]['Enums']["data_provenance"],"quality_grade": Database["public"]['Enums']["quality_grade"],"quantity_available": number,"quantity_reserved": number,"structural_suitable": boolean,"suitable_for": (Database["public"]['Enums']["product_category"])[],"unit": Database["public"]['Enums']["material_unit"],"updated_at": string,"workshop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "colour"?: string | null,"condition": Database["public"]['Enums']["material_condition"],"created_at"?: string,"id"?: string,"is_demo"?: boolean,"material_type": string,"name": string,"notes"?: string | null,"provenance"?: Database["public"]['Enums']["data_provenance"],"quality_grade"?: Database["public"]['Enums']["quality_grade"],"quantity_available": number,"quantity_reserved"?: number,"structural_suitable"?: boolean,"suitable_for"?: (Database["public"]['Enums']["product_category"])[],"unit": Database["public"]['Enums']["material_unit"],"updated_at"?: string,"workshop_id": string
                  }
                  Update: {
                    "colour"?: string | null,"condition"?: Database["public"]['Enums']["material_condition"],"created_at"?: string,"id"?: string,"is_demo"?: boolean,"material_type"?: string,"name"?: string,"notes"?: string | null,"provenance"?: Database["public"]['Enums']["data_provenance"],"quality_grade"?: Database["public"]['Enums']["quality_grade"],"quantity_available"?: number,"quantity_reserved"?: number,"structural_suitable"?: boolean,"suitable_for"?: (Database["public"]['Enums']["product_category"])[],"unit"?: Database["public"]['Enums']["material_unit"],"updated_at"?: string,"workshop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "materials_workshop_id_fkey"
      columns: ["workshop_id"]
isOneToOne: false
      referencedRelation: "workshops"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_email_verifications": {
                  Row: {
                    "created_at": string,"email": string,"expires_at": string,"token_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"expires_at": string,"token_hash": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"expires_at"?: string,"token_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_email_verifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_outbox": {
                  Row: {
                    "attempts": number,"created_at": string,"data_sent_at": string | null,"dedupe_key": string,"id": number,"last_error": string | null,"locked_at": string | null,"next_attempt_at": string,"notification_id": string | null,"payload": NonNullable<Json>,"priority": number,"sent_at": string | null,"status": string,"template": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"data_sent_at"?: string | null,"dedupe_key": string,"id"?: never,"last_error"?: string | null,"locked_at"?: string | null,"next_attempt_at"?: string,"notification_id"?: string | null,"payload"?: NonNullable<Json>,"priority"?: number,"sent_at"?: string | null,"status"?: string,"template": string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"data_sent_at"?: string | null,"dedupe_key"?: string,"id"?: never,"last_error"?: string | null,"locked_at"?: string | null,"next_attempt_at"?: string,"notification_id"?: string | null,"payload"?: NonNullable<Json>,"priority"?: number,"sent_at"?: string | null,"status"?: string,"template"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_outbox_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: false
      referencedRelation: "notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_outbox_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "email_deadline_reminder": boolean,"email_enabled": boolean,"email_impact_summary": boolean,"email_match_digest": boolean,"email_new_quotation": boolean,"email_order_completed": boolean,"email_order_status": boolean,"email_quotation_accepted": boolean,"email_verified_at": string | null,"updated_at": string,"user_id": string,"verified_email": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "email_deadline_reminder"?: boolean,"email_enabled"?: boolean,"email_impact_summary"?: boolean,"email_match_digest"?: boolean,"email_new_quotation"?: boolean,"email_order_completed"?: boolean,"email_order_status"?: boolean,"email_quotation_accepted"?: boolean,"email_verified_at"?: string | null,"updated_at"?: string,"user_id": string,"verified_email"?: string | null
                  }
                  Update: {
                    "email_deadline_reminder"?: boolean,"email_enabled"?: boolean,"email_impact_summary"?: boolean,"email_match_digest"?: boolean,"email_new_quotation"?: boolean,"email_order_completed"?: boolean,"email_order_status"?: boolean,"email_quotation_accepted"?: boolean,"email_verified_at"?: string | null,"updated_at"?: string,"user_id"?: string,"verified_email"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"dedupe_key": string,"entity_id": string | null,"id": string,"link_path": string | null,"read_at": string | null,"title": string,"type": Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"dedupe_key": string,"entity_id"?: string | null,"id"?: string,"link_path"?: string | null,"read_at"?: string | null,"title": string,"type": Database["public"]['Enums']["notification_type"],"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"dedupe_key"?: string,"entity_id"?: string | null,"id"?: string,"link_path"?: string | null,"read_at"?: string | null,"title"?: string,"type"?: Database["public"]['Enums']["notification_type"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"from_status": Database["public"]['Enums']["order_status"] | null,"id": string,"note": string | null,"order_id": string,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: string,"note"?: string | null,"order_id": string,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: string,"note"?: string | null,"order_id"?: string,"to_status"?: Database["public"]['Enums']["order_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "commission_rate": number,"completed_at": string | null,"created_at": string,"customer_id": string,"id": string,"is_demo": boolean,"quotation_id": string,"quotation_snapshot": NonNullable<Json>,"request_id": string,"status": Database["public"]['Enums']["order_status"],"total_price_ugx": number,"updated_at": string,"workshop_id": string,"_order_reservations": {
              "material_id": string,"quantity": number
            } | null,"_release_reservations": undefined | null
                  }
                  ComputedFields: "_order_reservations" | "_release_reservations"
                  Insert: {
                    "commission_rate": number,"completed_at"?: string | null,"created_at"?: string,"customer_id": string,"id"?: string,"is_demo"?: boolean,"quotation_id": string,"quotation_snapshot": NonNullable<Json>,"request_id": string,"status"?: Database["public"]['Enums']["order_status"],"total_price_ugx": number,"updated_at"?: string,"workshop_id": string
                  }
                  Update: {
                    "commission_rate"?: number,"completed_at"?: string | null,"created_at"?: string,"customer_id"?: string,"id"?: string,"is_demo"?: boolean,"quotation_id"?: string,"quotation_snapshot"?: NonNullable<Json>,"request_id"?: string,"status"?: Database["public"]['Enums']["order_status"],"total_price_ugx"?: number,"updated_at"?: string,"workshop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: true
      referencedRelation: "quotations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_workshop_id_fkey"
      columns: ["workshop_id"]
isOneToOne: false
      referencedRelation: "workshops"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_settings": {
                  Row: {
                    "commission_rate": number,"id": boolean,"notification_email_daily_limit": number,"notification_email_enabled": boolean,"notification_email_pause_reason": string | null,"notification_email_paused_until": string | null,"notification_email_per_recipient_daily_limit": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "commission_rate"?: number,"id"?: boolean,"notification_email_daily_limit"?: number,"notification_email_enabled"?: boolean,"notification_email_pause_reason"?: string | null,"notification_email_paused_until"?: string | null,"notification_email_per_recipient_daily_limit"?: number,"updated_at"?: string
                  }
                  Update: {
                    "commission_rate"?: number,"id"?: boolean,"notification_email_daily_limit"?: number,"notification_email_enabled"?: boolean,"notification_email_pause_reason"?: string | null,"notification_email_paused_until"?: string | null,"notification_email_per_recipient_daily_limit"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string,"id": string,"is_admin": boolean,"is_demo": boolean,"location_district": string | null,"phone": string | null,"role": Database["public"]['Enums']["user_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name": string,"id": string,"is_admin"?: boolean,"is_demo"?: boolean,"location_district"?: string | null,"phone"?: string | null,"role": Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string,"id"?: string,"is_admin"?: boolean,"is_demo"?: boolean,"location_district"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"quotation_materials": {
                  Row: {
                    "condition": Database["public"]['Enums']["material_condition"],"created_at": string,"id": string,"material_id": string | null,"material_type": string,"quantity": number,"quotation_id": string,"unit": Database["public"]['Enums']["material_unit"]
                  }
                  ComputedFields: never
                  Insert: {
                    "condition": Database["public"]['Enums']["material_condition"],"created_at"?: string,"id"?: string,"material_id"?: string | null,"material_type": string,"quantity": number,"quotation_id": string,"unit": Database["public"]['Enums']["material_unit"]
                  }
                  Update: {
                    "condition"?: Database["public"]['Enums']["material_condition"],"created_at"?: string,"id"?: string,"material_id"?: string | null,"material_type"?: string,"quantity"?: number,"quotation_id"?: string,"unit"?: Database["public"]['Enums']["material_unit"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotation_materials_material_id_fkey"
      columns: ["material_id"]
isOneToOne: false
      referencedRelation: "materials"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotation_materials_quotation_id_fkey"
      columns: ["quotation_id"]
isOneToOne: false
      referencedRelation: "quotations"
      referencedColumns: ["id"]
    }
                  ]
                },"quotations": {
                  Row: {
                    "assumptions": string | null,"baseline_new_material_qty": number | null,"baseline_unit": Database["public"]['Enums']["material_unit"] | null,"created_at": string,"expected_completion_date": string,"id": string,"is_demo": boolean,"method": string,"request_id": string,"route": Database["public"]['Enums']["fulfilment_route"],"status": Database["public"]['Enums']["quotation_status"],"total_price_ugx": number,"updated_at": string,"valid_until": string,"workshop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assumptions"?: string | null,"baseline_new_material_qty"?: number | null,"baseline_unit"?: Database["public"]['Enums']["material_unit"] | null,"created_at"?: string,"expected_completion_date": string,"id"?: string,"is_demo"?: boolean,"method": string,"request_id": string,"route": Database["public"]['Enums']["fulfilment_route"],"status"?: Database["public"]['Enums']["quotation_status"],"total_price_ugx": number,"updated_at"?: string,"valid_until": string,"workshop_id": string
                  }
                  Update: {
                    "assumptions"?: string | null,"baseline_new_material_qty"?: number | null,"baseline_unit"?: Database["public"]['Enums']["material_unit"] | null,"created_at"?: string,"expected_completion_date"?: string,"id"?: string,"is_demo"?: boolean,"method"?: string,"request_id"?: string,"route"?: Database["public"]['Enums']["fulfilment_route"],"status"?: Database["public"]['Enums']["quotation_status"],"total_price_ugx"?: number,"updated_at"?: string,"valid_until"?: string,"workshop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "quotations_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quotations_workshop_id_fkey"
      columns: ["workshop_id"]
isOneToOne: false
      referencedRelation: "workshops"
      referencedColumns: ["id"]
    }
                  ]
                },"request_matches": {
                  Row: {
                    "computed_at": string,"eligible": boolean,"engine_version": string,"exclusion_reasons": (string)[],"id": string,"material_summary": NonNullable<Json>,"reasons": (string)[],"request_id": string,"route": Database["public"]['Enums']["fulfilment_route"],"score": number | null,"score_components": NonNullable<Json>,"workshop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "computed_at"?: string,"eligible": boolean,"engine_version": string,"exclusion_reasons"?: (string)[],"id"?: string,"material_summary"?: NonNullable<Json>,"reasons"?: (string)[],"request_id": string,"route": Database["public"]['Enums']["fulfilment_route"],"score"?: number | null,"score_components"?: NonNullable<Json>,"workshop_id": string
                  }
                  Update: {
                    "computed_at"?: string,"eligible"?: boolean,"engine_version"?: string,"exclusion_reasons"?: (string)[],"id"?: string,"material_summary"?: NonNullable<Json>,"reasons"?: (string)[],"request_id"?: string,"route"?: Database["public"]['Enums']["fulfilment_route"],"score"?: number | null,"score_components"?: NonNullable<Json>,"workshop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "request_matches_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "requests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "request_matches_workshop_id_fkey"
      columns: ["workshop_id"]
isOneToOne: false
      referencedRelation: "workshops"
      referencedColumns: ["id"]
    }
                  ]
                },"requests": {
                  Row: {
                    "ai_extraction": Json | null,"ai_model": string | null,"ai_status": Database["public"]['Enums']["ai_status"],"budget_is_mandatory": boolean,"budget_ugx": number | null,"colour": string | null,"created_at": string,"customer_id": string,"deadline": string | null,"dimensions": string | null,"existing_item_available": boolean,"id": string,"image_observations": (string)[],"intended_use": string | null,"is_demo": boolean,"location_district": string | null,"material_preference": Database["public"]['Enums']["material_preference"],"missing_information": (string)[],"product": string | null,"product_category": Database["public"]['Enums']["product_category"] | null,"quantity": number | null,"raw_description": string,"reference_image_path": string | null,"request_type": Database["public"]['Enums']["request_type"],"required_materials": (string)[],"required_specialties": (string)[],"requirements_confirmed_at": string | null,"special_requirements": string | null,"status": Database["public"]['Enums']["request_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_extraction"?: Json | null,"ai_model"?: string | null,"ai_status"?: Database["public"]['Enums']["ai_status"],"budget_is_mandatory"?: boolean,"budget_ugx"?: number | null,"colour"?: string | null,"created_at"?: string,"customer_id": string,"deadline"?: string | null,"dimensions"?: string | null,"existing_item_available"?: boolean,"id"?: string,"image_observations"?: (string)[],"intended_use"?: string | null,"is_demo"?: boolean,"location_district"?: string | null,"material_preference"?: Database["public"]['Enums']["material_preference"],"missing_information"?: (string)[],"product"?: string | null,"product_category"?: Database["public"]['Enums']["product_category"] | null,"quantity"?: number | null,"raw_description": string,"reference_image_path"?: string | null,"request_type"?: Database["public"]['Enums']["request_type"],"required_materials"?: (string)[],"required_specialties"?: (string)[],"requirements_confirmed_at"?: string | null,"special_requirements"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "ai_extraction"?: Json | null,"ai_model"?: string | null,"ai_status"?: Database["public"]['Enums']["ai_status"],"budget_is_mandatory"?: boolean,"budget_ugx"?: number | null,"colour"?: string | null,"created_at"?: string,"customer_id"?: string,"deadline"?: string | null,"dimensions"?: string | null,"existing_item_available"?: boolean,"id"?: string,"image_observations"?: (string)[],"intended_use"?: string | null,"is_demo"?: boolean,"location_district"?: string | null,"material_preference"?: Database["public"]['Enums']["material_preference"],"missing_information"?: (string)[],"product"?: string | null,"product_category"?: Database["public"]['Enums']["product_category"] | null,"quantity"?: number | null,"raw_description"?: string,"reference_image_path"?: string | null,"request_type"?: Database["public"]['Enums']["request_type"],"required_materials"?: (string)[],"required_specialties"?: (string)[],"requirements_confirmed_at"?: string | null,"special_requirements"?: string | null,"status"?: Database["public"]['Enums']["request_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "requests_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"workshop_capabilities": {
                  Row: {
                    "created_at": string,"equipment": string | null,"id": string,"material_per_unit": number | null,"material_unit": Database["public"]['Enums']["material_unit"] | null,"max_height_cm": number | null,"max_length_cm": number | null,"max_width_cm": number | null,"min_lead_time_days": number,"product_category": Database["public"]['Enums']["product_category"],"service": Database["public"]['Enums']["service_type"],"specialties": (string)[],"updated_at": string,"weekly_capacity_units": number,"workshop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"equipment"?: string | null,"id"?: string,"material_per_unit"?: number | null,"material_unit"?: Database["public"]['Enums']["material_unit"] | null,"max_height_cm"?: number | null,"max_length_cm"?: number | null,"max_width_cm"?: number | null,"min_lead_time_days"?: number,"product_category": Database["public"]['Enums']["product_category"],"service": Database["public"]['Enums']["service_type"],"specialties"?: (string)[],"updated_at"?: string,"weekly_capacity_units": number,"workshop_id": string
                  }
                  Update: {
                    "created_at"?: string,"equipment"?: string | null,"id"?: string,"material_per_unit"?: number | null,"material_unit"?: Database["public"]['Enums']["material_unit"] | null,"max_height_cm"?: number | null,"max_length_cm"?: number | null,"max_width_cm"?: number | null,"min_lead_time_days"?: number,"product_category"?: Database["public"]['Enums']["product_category"],"service"?: Database["public"]['Enums']["service_type"],"specialties"?: (string)[],"updated_at"?: string,"weekly_capacity_units"?: number,"workshop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workshop_capabilities_workshop_id_fkey"
      columns: ["workshop_id"]
isOneToOne: false
      referencedRelation: "workshops"
      referencedColumns: ["id"]
    }
                  ]
                },"workshops": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"is_accepting_orders": boolean,"is_demo": boolean,"location_detail": string | null,"location_district": string | null,"name": string,"offers_delivery": boolean,"owner_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_accepting_orders"?: boolean,"is_demo"?: boolean,"location_detail"?: string | null,"location_district"?: string | null,"name": string,"offers_delivery"?: boolean,"owner_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"is_accepting_orders"?: boolean,"is_demo"?: boolean,"location_detail"?: string | null,"location_district"?: string | null,"name"?: string,"offers_delivery"?: boolean,"owner_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workshops_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_artisan_order":
{ Args: { "p_order_id": string }; Returns: {
              "commission_rate": number,
"completed_at": string | null,
"created_at": string,
"customer_id": string,
"id": string,
"is_demo": boolean,
"quotation_id": string,
"quotation_snapshot": NonNullable<Json>,
"request_id": string,
"status": Database["public"]['Enums']["order_status"],
"total_price_ugx": number,
"updated_at": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"_customer_order":
{ Args: { "p_order_id": string }; Returns: {
              "commission_rate": number,
"completed_at": string | null,
"created_at": string,
"customer_id": string,
"id": string,
"is_demo": boolean,
"quotation_id": string,
"quotation_snapshot": NonNullable<Json>,
"request_id": string,
"status": Database["public"]['Enums']["order_status"],
"total_price_ugx": number,
"updated_at": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"_enqueue_email":
{ Args: { "p_dedupe": string,"p_not_before"?: string,"p_notification"?: string,"p_payload": Json,"p_pref": string,"p_priority"?: number,"p_template": string,"p_user": string }; Returns: boolean
                           },
"_invoke_notification_worker":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"_kampala_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"_notification_email_verified":
{ Args: { "p_user": string }; Returns: boolean
                           },
"_notify":
{ Args: { "p_body": string,"p_dedupe": string,"p_email_pref"?: string,"p_email_template"?: string,"p_entity": string,"p_link": string,"p_title": string,"p_type": Database["public"]['Enums']["notification_type"],"p_user": string }; Returns: string
                           },
"_order_reservations":
{ Args: { "p_order": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: {
              "material_id": string,"quantity": number
            }[]
                           },
"_order_transition":
{ Args: { "p_note": string,"p_order": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']>,"p_to": Database["public"]['Enums']["order_status"] }; Returns: {
              "commission_rate": number,
"completed_at": string | null,
"created_at": string,
"customer_id": string,
"id": string,
"is_demo": boolean,
"quotation_id": string,
"quotation_snapshot": NonNullable<Json>,
"request_id": string,
"status": Database["public"]['Enums']["order_status"],
"total_price_ugx": number,
"updated_at": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"_release_reservations":
{ Args: { "p_order": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: undefined
                           },
"accept_quotation":
{ Args: { "p_quotation_id": string }; Returns: {
              "commission_rate": number,
"completed_at": string | null,
"created_at": string,
"customer_id": string,
"id": string,
"is_demo": boolean,
"quotation_id": string,
"quotation_snapshot": NonNullable<Json>,
"request_id": string,
"status": Database["public"]['Enums']["order_status"],
"total_price_ugx": number,
"updated_at": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"can_view_order":
{ Args: { "p_order_id": string }; Returns: boolean
                           },
"can_view_quotation":
{ Args: { "p_quotation_id": string }; Returns: boolean
                           },
"can_view_request":
{ Args: { "p_request_id": string }; Returns: boolean
                           },
"cancel_order":
{ Args: { "p_note"?: string,"p_order_id": string }; Returns: {
              "commission_rate": number,
"completed_at": string | null,
"created_at": string,
"customer_id": string,
"id": string,
"is_demo": boolean,
"quotation_id": string,
"quotation_snapshot": NonNullable<Json>,
"request_id": string,
"status": Database["public"]['Enums']["order_status"],
"total_price_ugx": number,
"updated_at": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"cancel_request":
{ Args: { "p_request_id": string }; Returns: {
              "ai_extraction": Json | null,
"ai_model": string | null,
"ai_status": Database["public"]['Enums']["ai_status"],
"budget_is_mandatory": boolean,
"budget_ugx": number | null,
"colour": string | null,
"created_at": string,
"customer_id": string,
"deadline": string | null,
"dimensions": string | null,
"existing_item_available": boolean,
"id": string,
"image_observations": (string)[],
"intended_use": string | null,
"is_demo": boolean,
"location_district": string | null,
"material_preference": Database["public"]['Enums']["material_preference"],
"missing_information": (string)[],
"product": string | null,
"product_category": Database["public"]['Enums']["product_category"] | null,
"quantity": number | null,
"raw_description": string,
"reference_image_path": string | null,
"request_type": Database["public"]['Enums']["request_type"],
"required_materials": (string)[],
"required_specialties": (string)[],
"requirements_confirmed_at": string | null,
"special_requirements": string | null,
"status": Database["public"]['Enums']["request_status"],
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "requests"
        isOneToOne: true
        isSetofReturn: false
      } },
"claim_notification_jobs":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,"id": number,"payload": Json,"recipient": string,"template": string
            }[]
                           },
"complete_notification_job":
{ Args: { "p_error"?: string,"p_id": number,"p_ok": boolean,"p_permanent"?: boolean }; Returns: undefined
                           },
"confirm_notification_email":
{ Args: { "p_token": string }; Returns: boolean
                           },
"confirm_order_completion":
{ Args: { "p_order_id": string }; Returns: {
              "actual_new_material_qty": number,
"artisan_proceeds_ugx": number,
"baseline_new_material_qty": number | null,
"commission_rate": number,
"commission_ugx": number,
"comparable_conventional_price_ugx": number | null,
"created_at": string,
"customer_id": string,
"customer_savings_ugx": number | null,
"id": string,
"is_demo": boolean,
"material_breakdown": NonNullable<Json>,
"material_totals": NonNullable<Json>,
"new_material_reduction_pct": number | null,
"new_material_reduction_qty": number | null,
"order_id": string,
"order_value_ugx": number,
"product_category": Database["public"]['Enums']["product_category"] | null,
"provenance": Database["public"]['Enums']["data_provenance"],
"recovered_material_qty": number,
"request_type": Database["public"]['Enums']["request_type"],
"route": Database["public"]['Enums']["fulfilment_route"],
"unit": Database["public"]['Enums']["material_unit"] | null,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "impact_records"
        isOneToOne: true
        isSetofReturn: false
      } },
"confirm_request":
{ Args: { "p_request_id": string }; Returns: {
              "ai_extraction": Json | null,
"ai_model": string | null,
"ai_status": Database["public"]['Enums']["ai_status"],
"budget_is_mandatory": boolean,
"budget_ugx": number | null,
"colour": string | null,
"created_at": string,
"customer_id": string,
"deadline": string | null,
"dimensions": string | null,
"existing_item_available": boolean,
"id": string,
"image_observations": (string)[],
"intended_use": string | null,
"is_demo": boolean,
"location_district": string | null,
"material_preference": Database["public"]['Enums']["material_preference"],
"missing_information": (string)[],
"product": string | null,
"product_category": Database["public"]['Enums']["product_category"] | null,
"quantity": number | null,
"raw_description": string,
"reference_image_path": string | null,
"request_type": Database["public"]['Enums']["request_type"],
"required_materials": (string)[],
"required_specialties": (string)[],
"requirements_confirmed_at": string | null,
"special_requirements": string | null,
"status": Database["public"]['Enums']["request_status"],
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "requests"
        isOneToOne: true
        isSetofReturn: false
      } },
"current_role_is":
{ Args: { "p_role": Database["public"]['Enums']["user_role"] }; Returns: boolean
                           },
"enqueue_deadline_reminders":
{ Args: { "p_today"?: string }; Returns: number
                           },
"enqueue_impact_summaries":
{ Args: { "p_today"?: string }; Returns: number
                           },
"enqueue_match_digests":
{ Args: { "p_today"?: string }; Returns: number
                           },
"get_display_names":
{ Args: { "p_ids": (string)[] }; Returns: {
              "full_name": string,"id": string
            }[]
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"mark_notification_job_data_sent":
{ Args: { "p_id": number }; Returns: undefined
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: number
                           },
"mark_order_ready":
{ Args: { "p_note"?: string,"p_order_id": string }; Returns: {
              "commission_rate": number,
"completed_at": string | null,
"created_at": string,
"customer_id": string,
"id": string,
"is_demo": boolean,
"quotation_id": string,
"quotation_snapshot": NonNullable<Json>,
"request_id": string,
"status": Database["public"]['Enums']["order_status"],
"total_price_ugx": number,
"updated_at": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"owns_workshop":
{ Args: { "p_workshop_id": string }; Returns: boolean
                           },
"pause_notification_email":
{ Args: { "p_minutes": number,"p_reason": string }; Returns: undefined
                           },
"prune_notifications":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"record_material_usage":
{ Args: { "p_items": Json,"p_order_id": string }; Returns: {
              "condition": Database["public"]['Enums']["material_condition"],
"created_at": string,
"id": string,
"material_id": string | null,
"material_type": string,
"order_id": string,
"provenance": Database["public"]['Enums']["data_provenance"],
"quantity_used": number,
"recorded_by": string | null,
"unit": Database["public"]['Enums']["material_unit"]
            }[]
                          SetofOptions: {
        from: "*"
        to: "material_usage"
        isOneToOne: false
        isSetofReturn: true
      } },
"release_notification_jobs":
{ Args: { "p_ids": (number)[] }; Returns: undefined
                           },
"request_notification_email_verification":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"respond_to_order":
{ Args: { "p_accept": boolean,"p_note"?: string,"p_order_id": string }; Returns: {
              "commission_rate": number,
"completed_at": string | null,
"created_at": string,
"customer_id": string,
"id": string,
"is_demo": boolean,
"quotation_id": string,
"quotation_snapshot": NonNullable<Json>,
"request_id": string,
"status": Database["public"]['Enums']["order_status"],
"total_price_ugx": number,
"updated_at": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"shares_order_with":
{ Args: { "p_profile_id": string }; Returns: boolean
                           },
"start_order":
{ Args: { "p_note"?: string,"p_order_id": string }; Returns: {
              "commission_rate": number,
"completed_at": string | null,
"created_at": string,
"customer_id": string,
"id": string,
"is_demo": boolean,
"quotation_id": string,
"quotation_snapshot": NonNullable<Json>,
"request_id": string,
"status": Database["public"]['Enums']["order_status"],
"total_price_ugx": number,
"updated_at": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"submit_quotation":
{ Args: { "p_assumptions": string,"p_baseline_new_material_qty": number,"p_baseline_unit": Database["public"]['Enums']["material_unit"],"p_expected_completion_date": string,"p_materials": Json,"p_method": string,"p_request_id": string,"p_route": Database["public"]['Enums']["fulfilment_route"],"p_total_price_ugx": number,"p_valid_until": string }; Returns: {
              "assumptions": string | null,
"baseline_new_material_qty": number | null,
"baseline_unit": Database["public"]['Enums']["material_unit"] | null,
"created_at": string,
"expected_completion_date": string,
"id": string,
"is_demo": boolean,
"method": string,
"request_id": string,
"route": Database["public"]['Enums']["fulfilment_route"],
"status": Database["public"]['Enums']["quotation_status"],
"total_price_ugx": number,
"updated_at": string,
"valid_until": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "quotations"
        isOneToOne: true
        isSetofReturn: false
      } },
"withdraw_quotation":
{ Args: { "p_quotation_id": string }; Returns: {
              "assumptions": string | null,
"baseline_new_material_qty": number | null,
"baseline_unit": Database["public"]['Enums']["material_unit"] | null,
"created_at": string,
"expected_completion_date": string,
"id": string,
"is_demo": boolean,
"method": string,
"request_id": string,
"route": Database["public"]['Enums']["fulfilment_route"],
"status": Database["public"]['Enums']["quotation_status"],
"total_price_ugx": number,
"updated_at": string,
"valid_until": string,
"workshop_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "quotations"
        isOneToOne: true
        isSetofReturn: false
      } }
          }
          Enums: {
            "ai_status": "not_requested"|"succeeded"|"failed"|"manual","data_provenance": "estimated"|"measured"|"declared","fulfilment_route": "repair"|"recovered_production"|"new_production","material_condition": "new"|"recovered","material_preference": "prefer_recovered"|"recovered_only"|"new_only"|"no_preference","material_unit": "kg"|"m"|"pieces","notification_type": "welcome"|"new_match"|"new_quotation"|"quotation_accepted"|"order_status"|"deadline_reminder"|"order_completed"|"impact_summary","order_status": "pending_acceptance"|"accepted"|"in_progress"|"ready_for_confirmation"|"completed"|"rejected"|"cancelled","product_category": "bags"|"clothing"|"accessories"|"home_textiles"|"furniture","quality_grade": "A"|"B"|"C","quotation_status": "submitted"|"accepted"|"rejected"|"withdrawn","request_status": "draft"|"open"|"ordered"|"completed"|"cancelled","request_type": "production"|"repair","service_type": "production"|"repair","user_role": "customer"|"artisan"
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
            "ai_status": ["not_requested", "succeeded", "failed", "manual"],"data_provenance": ["estimated", "measured", "declared"],"fulfilment_route": ["repair", "recovered_production", "new_production"],"material_condition": ["new", "recovered"],"material_preference": ["prefer_recovered", "recovered_only", "new_only", "no_preference"],"material_unit": ["kg", "m", "pieces"],"notification_type": ["welcome", "new_match", "new_quotation", "quotation_accepted", "order_status", "deadline_reminder", "order_completed", "impact_summary"],"order_status": ["pending_acceptance", "accepted", "in_progress", "ready_for_confirmation", "completed", "rejected", "cancelled"],"product_category": ["bags", "clothing", "accessories", "home_textiles", "furniture"],"quality_grade": ["A", "B", "C"],"quotation_status": ["submitted", "accepted", "rejected", "withdrawn"],"request_status": ["draft", "open", "ordered", "completed", "cancelled"],"request_type": ["production", "repair"],"service_type": ["production", "repair"],"user_role": ["customer", "artisan"]
          }
        }
} as const
