export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];
export type CatalogueDietaryType = "vegetarian" | "egg" | "non_vegetarian";

type ServiceHistoryRow = {
  visit_id: string | null;
  occurrence_id: string | null;
  booking_id: string;
  service_date: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  started_at: string | null;
  completed_at: string | null;
  status: string;
  cook_id: string | null;
  cook_name: string | null;
  customer_name: string | null;
  selected_items: Json;
  exception_resolved: boolean;
  ambiguous_history: boolean;
  sort_at: string;
};

export type Database = {
  public: {
    Tables: {
      booking_occurrence_execution_events: {
        Row: {
          id: number;
          occurrence_id: string;
          visit_id: string;
          previous_status: string | null;
          new_status: string;
          actor_id: string;
          reason: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      booking_occurrence_assignment_events: {
        Row: {
          id: number;
          occurrence_id: string;
          previous_cook_id: string | null;
          assigned_cook_id: string | null;
          previous_status: string | null;
          new_status: string | null;
          actor_id: string;
          reason: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      booking_occurrences: {
        Row: {
          id: string;
          booking_id: string;
          service_date: string;
          start_time: string;
          end_time: string;
          duration_minutes: number;
          status: "planned" | "scheduled" | "completed" | "cancelled";
          assigned_cook_id: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      locality_travel_times: {
        Row: {
          from_service_area_id: string;
          to_service_area_id: string;
          travel_minutes: number;
          updated_at: string;
          updated_by: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      service_duration_options: {
        Row: {
          minutes: number;
          enabled: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      cook_leave_requests: {
        Row: {
          id: string;
          cook_id: string;
          leave_date: string;
          start_time: string;
          end_time: string;
          full_day: boolean;
          reason: string;
          status: string;
          created_at: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          review_note: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      cook_documents: {
        Row: {
          id: string;
          cook_id: string;
          kind: string;
          object_path: string;
          status: string;
          is_current: boolean;
          expires_on: string | null;
          submitted_at: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          review_note: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      cook_document_audit: {
        Row: {
          id: number;
          document_id: string;
          actor_id: string;
          action: string;
          note: string | null;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      workforce_meal_windows: {
        Row: {
          id: string;
          start_minute: number;
          end_minute: number;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          id: string;
          start_minute: number;
          end_minute: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          id?: string;
          start_minute?: number;
          end_minute?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      service_areas: {
        Row: {
          id: string;
          name: string;
          city: string;
          state: string;
          postal_codes: string[];
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          city: string;
          state: string;
          postal_codes?: string[];
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          city?: string;
          state?: string;
          postal_codes?: string[];
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      cook_service_areas: {
        Row: {
          cook_id: string;
          service_area_id: string;
        };
        Insert: {
          cook_id: string;
          service_area_id: string;
        };
        Update: {
          cook_id?: string;
          service_area_id?: string;
        };
        Relationships: [];
      };
      customer_profiles: {
        Row: {
          user_id: string;
          full_name: string;
          contact_phone: string | null;
          created_at: string;
        };
        Insert: {
          user_id: string;
          full_name: string;
          contact_phone?: string | null;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          full_name?: string;
          contact_phone?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      customer_addresses: {
        Row: {
          id: string;
          user_id: string;
          label: string;
          address_line_1: string;
          address_line_2: string | null;
          landmark: string | null;
          city: string;
          state: string;
          postal_code: string;
          service_area_id: string | null;
          is_default: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          label: string;
          address_line_1: string;
          address_line_2?: string | null;
          landmark?: string | null;
          city: string;
          state: string;
          postal_code: string;
          service_area_id?: string | null;
          is_default?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          label?: string;
          address_line_1?: string;
          address_line_2?: string | null;
          landmark?: string | null;
          city?: string;
          state?: string;
          postal_code?: string;
          service_area_id?: string | null;
          is_default?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      cook_applications: {
        Row: {
          user_id: string;
          full_name: string;
          email: string | null;
          email_verified_at: string | null;
          phone: string;
          phone_verified_at: string | null;
          supported_cuisines: string[];
          can_cook_non_veg: boolean;
          service_postal_codes: string[];
          available_weekdays: number[];
          available_from: string;
          available_to: string;
          experience_years: number | null;
          bio: string | null;
          status: string;
          rejection_reason: string | null;
          created_at: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
        };
        Insert: {
          user_id: string;
          full_name: string;
          email?: string | null;
          email_verified_at?: string | null;
          phone: string;
          phone_verified_at?: string | null;
          supported_cuisines: string[];
          can_cook_non_veg?: boolean;
          service_postal_codes: string[];
          available_weekdays: number[];
          available_from: string;
          available_to: string;
          experience_years?: number | null;
          bio?: string | null;
          status?: string;
          rejection_reason?: string | null;
          created_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
        };
        Update: {
          user_id?: string;
          full_name?: string;
          email?: string | null;
          email_verified_at?: string | null;
          phone?: string;
          phone_verified_at?: string | null;
          supported_cuisines?: string[];
          can_cook_non_veg?: boolean;
          service_postal_codes?: string[];
          available_weekdays?: number[];
          available_from?: string;
          available_to?: string;
          experience_years?: number | null;
          bio?: string | null;
          status?: string;
          rejection_reason?: string | null;
          created_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
        };
        Relationships: [];
      };
      cook_profiles: {
        Row: {
          id: string;
          display_name: string;
          supported_cuisines: string[];
          can_cook_non_veg: boolean;
          experience_years: number | null;
          bio: string | null;
          service_postal_codes: string[];
          available_weekdays: number[];
          available_from: string;
          available_to: string;
          is_active: boolean;
          evening_available_from: string | null;
          evening_available_to: string | null;
          primary_service_area_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          display_name: string;
          supported_cuisines: string[];
          can_cook_non_veg?: boolean;
          experience_years?: number | null;
          bio?: string | null;
          service_postal_codes: string[];
          available_weekdays: number[];
          available_from: string;
          available_to: string;
          is_active?: boolean;
          evening_available_from?: string | null;
          evening_available_to?: string | null;
          primary_service_area_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          supported_cuisines?: string[];
          can_cook_non_veg?: boolean;
          experience_years?: number | null;
          bio?: string | null;
          service_postal_codes?: string[];
          available_weekdays?: number[];
          available_from?: string;
          available_to?: string;
          is_active?: boolean;
          evening_available_from?: string | null;
          evening_available_to?: string | null;
          primary_service_area_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      booking_quotes: {
        Row: {
          booking_id: string;
          customer_id: string;
          request_id: string;
          request_details: Json;
          currency: string;
          frequency: string;
          selected_items: Json;
          service_duration_minutes: number;
          pricing_key: string;
          pricing_updated_at: string;
          base_price: number;
          per_visit_price: number;
          visit_count: number;
          charges: Json;
          total: number;
          created_at: string;
          confirmed_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      customer_bookings: {
        Row: {
          id: string;
          customer_id: string;
          address_id: string;
          cook_id: string;
          cook_name: string;
          cuisine: string | null;
          party_size: number | null;
          schedule_type: string;
          recurrence_frequency: string | null;
          service_date: string | null;
          subscription_start_date: string | null;
          weekdays: number[] | null;
          start_time: string;
          end_time: string;
          service_duration_minutes: number;
          optional_duration_selected: boolean;
          assignment_mode: string;
          selected_items: Json;
          status: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          customer_id?: string;
          address_id: string;
          cook_id: string;
          cook_name: string;
          cuisine: string | null;
          party_size?: number | null;
          schedule_type: string;
          recurrence_frequency?: string | null;
          service_date?: string | null;
          subscription_start_date?: string | null;
          weekdays?: number[] | null;
          start_time: string;
          end_time: string;
          assignment_mode: string;
          selected_items?: Json;
          status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          customer_id?: string;
          address_id?: string;
          cook_id?: string;
          cook_name?: string;
          cuisine?: string | null;
          party_size?: number | null;
          schedule_type?: string;
          recurrence_frequency?: string | null;
          service_date?: string | null;
          subscription_start_date?: string | null;
          weekdays?: number[] | null;
          start_time?: string;
          end_time?: string;
          assignment_mode?: string;
          selected_items?: Json;
          status?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      booking_destinations: {
        Row: {
          booking_id: string;
          place_id: string;
          confirmed_at: string;
        };
        Insert: {
          booking_id: string;
          place_id: string;
          confirmed_at?: string;
        };
        Update: {
          booking_id?: string;
          place_id?: string;
          confirmed_at?: string;
        };
        Relationships: [];
      };
      cook_earnings_policy: {
        Row: {
          id: boolean;
          verified_visits_from: string;
        };
        Insert: {
          id?: boolean;
          verified_visits_from?: string;
        };
        Update: {
          id?: boolean;
          verified_visits_from?: string;
        };
        Relationships: [];
      };
      visit_duration_rule_versions: {
        Row: {
          version: number;
          active: boolean;
          published_by: string | null;
          created_at: string;
        };
        Insert: {
          version?: never;
          active?: boolean;
          published_by?: string | null;
          created_at?: string;
        };
        Update: {
          version?: never;
          active?: boolean;
          published_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      visit_duration_rules: {
        Row: {
          id: string;
          version: number;
          min_people: number;
          max_people: number;
          dish_count: number;
          duration_minutes: number;
          is_exact_match: boolean;
        };
        Insert: {
          id?: string;
          version: number;
          min_people: number;
          max_people: number;
          dish_count: number;
          duration_minutes: number;
          is_exact_match?: boolean;
        };
        Update: {
          id?: string;
          version?: number;
          min_people?: number;
          max_people?: number;
          dish_count?: number;
          duration_minutes?: number;
          is_exact_match?: boolean;
        };
        Relationships: [];
      };
      booking_occurrence_assignments: {
        Row: {
          booking_id: string;
          service_date: string;
          original_cook_id: string;
          assigned_cook_id: string;
          status: "original" | "reassigned";
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      booking_occurrence_assignment_audit: {
        Row: {
          id: number;
          booking_id: string;
          service_date: string;
          original_cook_id: string;
          previous_cook_id: string;
          new_cook_id: string;
          previous_status: "original" | "reassigned";
          new_status: "original" | "reassigned";
          reason: string;
          actor_id: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      recurring_occurrence_exceptions: {
        Row: {
          booking_id: string;
          service_date: string;
          cook_id: string;
          reason: string;
          status: "open" | "resolved";
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      booking_visits: {
        Row: {
          id: string;
          booking_id: string | null;
          occurrence_id: string | null;
          service_date: string;
          arrived_at: string | null;
          arrived_by: string | null;
          execution_status:
            | "arrived"
            | "verified"
            | "in_progress"
            | "completed"
            | "cancelled"
            | "exception"
            | null;
          execution_cook_id: string | null;
          verified_at: string | null;
          verified_by: string | null;
          started_by: string | null;
          exception_from_status: string | null;
          started_at: string | null;
          completed_at: string | null;
          completed_by_cook_id: string | null;
          start_code_attempts: number;
          end_code_attempts: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          booking_id: string;
          occurrence_id?: never;
          service_date: string;
          arrived_at?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
          completed_by_cook_id?: string | null;
          start_code_attempts?: number;
          end_code_attempts?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          booking_id?: string;
          occurrence_id?: never;
          service_date?: string;
          arrived_at?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
          completed_by_cook_id?: string | null;
          start_code_attempts?: number;
          end_code_attempts?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      catalogue_meals: {
        Row: {
          id: string;
          name: string;
          sort_order: number;
          is_active: boolean;
        };
        Insert: {
          id: string;
          name: string;
          sort_order: number;
          is_active?: boolean;
        };
        Update: {
          id?: string;
          name?: string;
          sort_order?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      catalogue_subcategories: {
        Row: {
          id: string;
          meal_id: string;
          name: string;
          sort_order: number;
          is_active: boolean;
        };
        Insert: {
          id?: string;
          meal_id: string;
          name: string;
          sort_order: number;
          is_active?: boolean;
        };
        Update: {
          id?: string;
          meal_id?: string;
          name?: string;
          sort_order?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      catalogue_dishes: {
        Row: {
          id: string;
          name: string;
          normalized_name: string;
          dietary_type: CatalogueDietaryType;
          is_active: boolean;
        };
        Insert: {
          id?: string;
          name: string;
          dietary_type: CatalogueDietaryType;
          is_active?: boolean;
        };
        Update: {
          id?: string;
          name?: string;
          dietary_type?: CatalogueDietaryType;
          is_active?: boolean;
        };
        Relationships: [];
      };
      catalogue_meal_dishes: {
        Row: {
          subcategory_id: string;
          dish_id: string;
          is_active: boolean;
        };
        Insert: {
          subcategory_id: string;
          dish_id: string;
          is_active?: boolean;
        };
        Update: {
          subcategory_id?: string;
          dish_id?: string;
          is_active?: boolean;
        };
        Relationships: [];
      };
      catalogue_extras: {
        Row: {
          id: string;
          meal_id: string;
          name: string;
          normalized_name: string;
          is_active: boolean;
        };
        Insert: {
          id?: string;
          meal_id: string;
          name: string;
          is_active?: boolean;
        };
        Update: {
          id?: string;
          meal_id?: string;
          name?: string;
          is_active?: boolean;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: {
          key: string;
          numeric_value: number;
          description: string;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          key: string;
          numeric_value: number;
          description: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          key?: string;
          numeric_value?: number;
          description?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      rise_duration_reviews: {
        Row: {
          id: string;
          customer_id: string;
          idempotency_key: string;
          service_date: string;
          meal_type: string;
          household_size: number;
          dish_ids: string[];
          dish_snapshot: Json;
          duration_rule_version: number;
          status: string;
          approved_duration_minutes: number | null;
          admin_note: string | null;
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          customer_id: string;
          idempotency_key: string;
          service_date: string;
          meal_type: string;
          household_size: number;
          dish_ids: string[];
          dish_snapshot: Json;
          duration_rule_version: number;
          status?: string;
          approved_duration_minutes?: number | null;
          admin_note?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          customer_id?: string;
          idempotency_key?: string;
          service_date?: string;
          meal_type?: string;
          household_size?: number;
          dish_ids?: string[];
          dish_snapshot?: Json;
          duration_rule_version?: number;
          status?: string;
          approved_duration_minutes?: number | null;
          admin_note?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      cook_support_requests: {
        Row: {
          id: string;
          cook_id: string;
          booking_id: string | null;
          category: string;
          message: string;
          status: string;
          admin_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          cook_id?: string;
          booking_id?: string | null;
          category: string;
          message: string;
          status?: string;
          admin_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          cook_id?: string;
          booking_id?: string | null;
          category?: string;
          message?: string;
          status?: string;
          admin_note?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cook_payouts: {
        Row: {
          id: string;
          cook_id: string;
          amount: number;
          period_label: string;
          reference_note: string | null;
          paid_at: string;
          recorded_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          cook_id: string;
          amount: number;
          period_label: string;
          reference_note?: string | null;
          paid_at?: string;
          recorded_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          cook_id?: string;
          amount?: number;
          period_label?: string;
          reference_note?: string | null;
          paid_at?: string;
          recorded_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      admin_legacy_recurring_occurrence_exceptions: {
        Args: Record<string, never>;
        Returns: Database["public"]["Tables"]["recurring_occurrence_exceptions"]["Row"][];
      };
      admin_occurrence_revalidation_exceptions: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          booking_id: string;
          service_date: string;
          start_time: string;
          end_time: string;
          duration_minutes: number;
          status: "planned" | "scheduled";
          assigned_cook_id: string | null;
          reason: string;
          checked_at: string;
          booking_status: string;
        }[];
      };
      reassign_assigned_booking_occurrence: {
        Args: {
          p_booking_id: string;
          p_occurrence_id: string;
          p_service_date: string;
          p_expected_cook_id: string;
          p_cook_id: string;
          p_admin_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      transition_occurrence_visit: {
        Args: {
          p_occurrence_id: string;
          p_action: string;
          p_reason?: string | null;
        };
        Returns: string;
      };
      admin_transition_occurrence_visit: {
        Args: {
          p_occurrence_id: string;
          p_action: string;
          p_actor: string;
          p_reason: string;
        };
        Returns: string;
      };
      my_service_history: {
        Args: Record<string, never>;
        Returns: ServiceHistoryRow[];
      };
      admin_service_history: {
        Args: Record<string, never>;
        Returns: ServiceHistoryRow[];
      };
      admin_occurrence_payout_review: {
        Args: Record<string, never>;
        Returns: {
          occurrence_id: string;
          visit_id: string | null;
          booking_id: string;
          service_date: string;
          cook_id: string | null;
          execution_status: string;
          payout_id: string | null;
          review_state: string;
        }[];
      };
      admin_occurrence_payout_reconciliation: {
        Args: Record<string, never>;
        Returns: { classification: string; total: number }[];
      };
      my_occurrence_earnings_review: {
        Args: Record<string, never>;
        Returns: {
          occurrence_id: string;
          booking_id: string;
          service_date: string;
          execution_status: string;
          payout_id: string | null;
          review_state: string;
        }[];
      };
      admin_workforce_legacy_parent_ids: {
        Args: { p_booking_ids: string[]; p_date: string };
        Returns: { booking_id: string }[];
      };
      admin_workforce_occurrences: {
        Args: { p_date: string };
        Returns: {
          id: string;
          booking_id: string;
          service_date: string;
          start_time: string;
          end_time: string;
          status: "planned" | "scheduled" | "completed" | "cancelled";
          assigned_cook_id: string | null;
          address_id: string;
          service_area_id: string | null;
          interval_start: string;
          interval_end: string;
          interval_source: "scheduled" | "actual";
        }[];
      };
      admin_workforce_occurrence_conflicts: {
        Args: { p_date: string };
        Returns: {
          cook_id: string;
          first_occurrence_id: string;
          second_occurrence_id: string;
          first_start: string;
          first_end: string;
          second_start: string;
          second_end: string;
          first_source: "scheduled" | "actual";
          second_source: "scheduled" | "actual";
          first_area_id: string | null;
          second_area_id: string | null;
          conflict_type: "overlap" | "travel";
          reason: string;
        }[];
      };
      cook_occurrence_backed_bookings: {
        Args: Record<string, never>;
        Returns: { booking_id: string }[];
      };
      historical_visit_classification_summary: {
        Args: Record<string, never>;
        Returns: { classification: string; total: number }[];
      };
      list_portal_occurrence_visits: {
        Args: Record<string, never>;
        Returns: {
          occurrence_id: string;
          booking_id: string;
          service_date: string;
          start_time: string;
          end_time: string;
          duration_minutes: number;
          occurrence_status:
            "planned" | "scheduled" | "completed" | "cancelled";
          assigned_cook_id: string | null;
          cook_name: string | null;
          customer_name: string | null;
          visit_id: string | null;
          execution_status:
            | "arrived"
            | "verified"
            | "in_progress"
            | "completed"
            | "cancelled"
            | "exception"
            | null;
          arrived_at: string | null;
          verified_at: string | null;
          started_at: string | null;
          completed_at: string | null;
          assignment_accepted: boolean;
          offered_policy_version: string | null;
          offered_cook_basis_points: number | null;
        }[];
      };
      accept_occurrence_assignment: {
        Args: { p_occurrence_id: string; p_policy_version: string };
        Returns: string;
      };
      record_confirmed_cook_payout_for_visits: {
        Args: {
          p_cook_id: string;
          p_amount: number;
          p_period_label: string;
          p_reference_note: string;
          p_recorded_by: string;
          p_visit_ids: string[];
          p_transfer_confirmed: boolean;
        };
        Returns: string;
      };
      list_assigned_cook_occurrences: {
        Args: Record<string, never>;
        Returns: {
          occurrence_id: string;
          booking_id: string;
          service_date: string;
          start_time: string;
          end_time: string;
          party_size: number | null;
          selected_items: Json;
          booking_created_at: string;
          address_id: string;
          address: {
            id: string;
            label: string;
            address_line_1: string;
            address_line_2: string | null;
            landmark: string | null;
            city: string;
            state: string;
            postal_code: string;
          };
          destination: { place_id: string; confirmed_at: string } | null;
        }[];
      };
      customer_occurrence_summaries: {
        Args: { p_booking_ids: string[] };
        Returns: {
          booking_id: string;
          planned_count: number;
          scheduled_count: number;
          completed_count: number;
          cancelled_count: number;
          future_cancellable_count: number;
        }[];
      };
      my_completed_cook_visits: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          booking_id: string;
          service_date: string;
          started_at: string | null;
          completed_at: string | null;
          completed_by_cook_id: string | null;
        }[];
      };
      assign_booking_occurrence: {
        Args: {
          p_booking_id: string;
          p_occurrence_id: string;
          p_service_date: string;
          p_cook_id: string;
          p_admin_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      reassign_booking_occurrence: {
        Args: {
          p_booking_id: string;
          p_service_date: string;
          p_cook_id: string;
          p_admin_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      unpaid_cook_payout_visits: {
        Args: Record<string, never>;
        Returns: {
          visit_id: string;
          booking_id: string;
          cook_id: string;
          service_date: string;
        }[];
      };
      historical_visits_for_reconciliation: {
        Args: Record<string, never>;
        Returns: {
          visit_id: string;
          booking_id: string;
          cook_id: string;
          service_date: string;
        }[];
      };
      reconcile_historical_visit: {
        Args: {
          p_visit_id: string;
          p_decision: "verified_unpaid" | "verified_paid";
          p_evidence: string;
          p_attested: boolean;
          p_admin_id: string;
        };
        Returns: undefined;
      };
      record_cook_payout_for_visits: {
        Args: {
          p_cook_id: string;
          p_amount: number;
          p_period_label: string;
          p_reference_note: string | null;
          p_recorded_by: string;
          p_visit_ids: string[];
        };
        Returns: string;
      };
      update_locality_travel_time: {
        Args: {
          p_from: string;
          p_to: string;
          p_minutes: number | null;
          p_updated_by: string;
        };
        Returns: undefined;
      };
      update_service_duration_options: {
        Args: { p_enabled_minutes: number[]; p_updated_by: string };
        Returns: undefined;
      };
      calculate_booking_quote: {
        Args: { p_frequency: string; p_duration_minutes: number };
        Returns: {
          pricing_key: string;
          pricing_updated_at: string;
          base_price: number;
          per_visit_price: number;
          visit_count: number;
          total: number;
        }[];
      };
      calculate_monthly_package_terms: {
        Args: {
          p_start_date: string;
          p_frequency: string;
          p_weekly_off: number;
        };
        Returns: {
          activation_date: string;
          expiry_date: string;
          included_visits: number;
          weekly_off_days: number;
          eligible_service_days: number;
          calendar_matches_entitlement: boolean;
        }[];
      };
      get_monthly_package_pricing: {
        Args: Record<string, never>;
        Returns: {
          frequency: string;
          price_paise: number;
          duration_days: number;
          visit_count: number;
          enabled: boolean;
          version: number;
          updated_at: string;
          updated_by: string | null;
        }[];
      };
      update_monthly_package_pricing: {
        Args: {
          p_frequency: string;
          p_price_paise: number;
          p_duration_days: number;
          p_visit_count: number;
          p_enabled: boolean;
          p_expected_version: number;
          p_admin_id: string;
        };
        Returns: {
          frequency: string;
          price_paise: number;
          duration_days: number;
          visit_count: number;
          enabled: boolean;
          version: number;
          updated_at: string;
          updated_by: string | null;
        };
      };
      preview_monthly_package: {
        Args: {
          p_start_date: string;
          p_frequency: string;
          p_weekly_off: number;
        };
        Returns: {
          activation_date: string;
          expiry_date: string;
          duration_days: number;
          visit_count: number;
          price_paise: number;
          pricing_version: number;
          weekly_off_dates: string[];
          schedule_supported: boolean;
        }[];
      };
      preview_monthly_package_occurrences: {
        Args: {
          p_start_date: string;
          p_frequency: string;
          p_weekly_off: number;
          p_start_times: string[];
          p_durations: number[];
        };
        Returns: {
          service_date: string;
          visit_slot: number;
          start_time: string;
          end_time: string;
          duration_minutes: number;
          pricing_version: number;
        }[];
      };
      create_one_time_booking_with_quote: {
        Args: {
          p_request_id: string;
          p_address_id: string;
          p_service_date: string;
          p_start_time: string;
          p_assignment_mode: string;
          p_cook_id: string | null;
          p_selected_dish_ids: string[];
          p_selected_extra_ids: string[];
          p_party_size: number;
          p_optional_duration_minutes: number | null;
          p_expected_base_price: number;
          p_expected_total: number;
        };
        Returns: string;
      };
      create_recurring_booking_with_duration: {
        Args: {
          p_address_id: string;
          p_service_date: string | null;
          p_subscription_start_date: string | null;
          p_weekdays: number[] | null;
          p_start_time: string;
          p_assignment_mode: string;
          p_cook_id: string | null;
          p_selected_dish_ids: string[];
          p_selected_extra_ids: string[];
          p_party_size: number;
          p_optional_duration_minutes: number | null;
        };
        Returns: string;
      };
      create_customer_booking_with_duration: {
        Args: {
          p_address_id: string;
          p_schedule_type: string;
          p_service_date: string | null;
          p_subscription_start_date: string | null;
          p_weekdays: number[] | null;
          p_start_time: string;
          p_assignment_mode: string;
          p_cook_id: string | null;
          p_selected_dish_ids: string[];
          p_selected_extra_ids: string[];
          p_party_size: number;
          p_optional_duration_minutes: number | null;
        };
        Returns: string;
      };
      submit_cook_leave: {
        Args: {
          p_date: string;
          p_start: string | null;
          p_end: string | null;
          p_full_day: boolean;
          p_reason: string;
        };
        Returns: string;
      };
      review_cook_leave: {
        Args: {
          p_leave_id: string;
          p_reviewer_id: string;
          p_decision: string;
          p_note: string | null;
        };
        Returns: undefined;
      };
      admin_leave_conflicts: {
        Args: Record<string, never>;
        Returns: { leave_id: string; booking_id: string }[];
      };
      submit_cook_document: {
        Args: { p_kind: string; p_object_path: string };
        Returns: string;
      };
      review_cook_document: {
        Args: {
          p_document_id: string;
          p_reviewer_id: string;
          p_decision: string;
          p_note?: string | null;
          p_expires_on?: string | null;
        };
        Returns: undefined;
      };
      update_workforce_planning_settings: {
        Args: { p_windows: Json; p_reserve: number; p_updated_by: string };
        Returns: undefined;
      };
      update_cook_service_areas: {
        Args: { p_service_area_ids: string[] };
        Returns: undefined;
      };
      update_cook_localities: {
        Args: {
          p_service_area_ids: string[];
          p_primary_service_area_id: string;
        };
        Returns: undefined;
      };
      admin_set_cook_localities: {
        Args: {
          p_cook_id: string;
          p_service_area_ids: string[];
          p_primary_service_area_id: string;
        };
        Returns: undefined;
      };
      confirm_customer_booking_place: {
        Args: {
          p_booking_id: string;
          p_place_id: string;
          p_expected_address: string;
        };
        Returns: undefined;
      };
      calculate_rise_cooking_price: {
        Args: {
          p_plan: string;
          p_total_cooking_minutes: number;
        };
        Returns: {
          status: string;
          hourly_rate: number | null;
          price_rupees: number | null;
        }[];
      };
      calculate_rise_subscription_period: {
        Args: {
          p_start_date: string;
          p_frequency: string;
          p_period_index: number;
        };
        Returns: {
          period_start: string;
          period_end_exclusive: string;
        }[];
      };
      calculate_rise_subscription_visit_dates: {
        Args: {
          p_start_date: string;
          p_frequency: string;
          p_period_index: number;
          p_weekly_off: number;
        };
        Returns: {
          service_date: string;
        }[];
      };
      generate_rise_subscription_meal_visits: {
        Args: {
          p_start_date: string;
          p_frequency: string;
          p_period_index: number;
          p_weekly_off: number;
          p_meals: string[];
        };
        Returns: {
          service_date: string;
          meal_type: string;
        }[];
      };
      preview_rise_subscription_visit_durations: {
        Args: {
          p_start_date: string;
          p_frequency: string;
          p_period_index: number;
          p_weekly_off: number;
          p_meals: string[];
          p_household_size: number;
          p_visit_dishes: Json;
        };
        Returns: {
          service_date: string;
          meal_type: string;
          dish_count: number;
          status: string;
          duration_minutes: number | null;
          duration_rule_id: string | null;
          duration_rule_version: number;
        }[];
      };
      request_rise_duration_review: {
        Args: {
          p_idempotency_key: string;
          p_service_date: string;
          p_meal_type: string;
          p_household_size: number;
          p_dish_ids: string[];
        };
        Returns: string;
      };
      decide_rise_duration_review: {
        Args: {
          p_request_id: string;
          p_reviewer_id: string;
          p_decision: string;
          p_duration_minutes: number | null;
          p_note: string | null;
        };
        Returns: string;
      };
      calculate_cook_daily_workload: {
        Args: {
          p_cooking_minutes: number;
          p_travel_minutes: number;
          p_buffer_minutes: number;
        };
        Returns: {
          capacity_minutes: number;
          total_workload_minutes: number;
          remaining_minutes: number;
          within_capacity: boolean;
        }[];
      };
      calculate_rise_daily_workload: {
        Args: {
          p_cooking_minutes: number[];
          p_travel_minutes: number[];
          p_buffer_per_visit: number;
        };
        Returns: {
          visit_count: number;
          cooking_minutes: number;
          travel_minutes: number;
          buffer_minutes: number;
          capacity_minutes: number;
          total_workload_minutes: number;
          remaining_minutes: number;
          within_capacity: boolean;
        }[];
      };
      preview_rise_daily_schedule: {
        Args: { p_visits: Json };
        Returns: {
          visit_count: number;
          cooking_minutes: number;
          travel_minutes: number;
          buffer_minutes: number;
          capacity_minutes: number;
          total_workload_minutes: number;
          remaining_minutes: number;
          within_capacity: boolean;
          has_overlap: boolean;
          has_insufficient_gap: boolean;
          exceeds_day: boolean;
          fits_capacity_and_travel: boolean;
        }[];
      };
      calculate_visit_duration: {
        Args: {
          p_household_size: number;
          p_dish_count: number;
        };
        Returns: {
          status: string;
          duration_minutes: number | null;
          duration_rule_id: string | null;
          duration_rule_version: number;
        }[];
      };
      publish_visit_duration_rules: {
        Args: {
          p_rules: Json;
          p_published_by: string | null;
        };
        Returns: number;
      };
      set_default_customer_address: {
        Args: { address_id: string };
        Returns: undefined;
      };
      find_available_cooks: {
        Args: {
          p_address_id: string;
          p_cuisine: string | null;
          p_schedule_type: string;
          p_service_date: string | null;
          p_subscription_start_date: string | null;
          p_weekdays: number[] | null;
          p_start_time: string;
          p_end_time: string;
        };
        Returns: {
          id: string;
          display_name: string;
          supported_cuisines: string[];
          service_postal_codes: string[];
          available_weekdays: number[];
          available_from: string;
          available_to: string;
        }[];
      };
      find_available_cooks_for_occurrence: {
        Args: {
          p_booking_id: string;
          p_occurrence_id: string;
        };
        Returns: {
          occurrence_id: string;
          service_date: string;
          start_time: string;
          duration_minutes: number;
          id: string;
          display_name: string;
          supported_cuisines: string[];
          service_postal_codes: string[];
          available_weekdays: number[];
          available_from: string;
          available_to: string;
        }[];
      };
      create_customer_booking: {
        Args: {
          p_address_id: string;
          p_cuisine: string | null;
          p_schedule_type: string;
          p_service_date: string | null;
          p_weekdays: number[] | null;
          p_start_time: string;
          p_end_time: string;
          p_assignment_mode: string;
          p_cook_id?: string | null;
        };
        Returns: string;
      };
      create_customer_booking_with_menu: {
        Args: {
          p_address_id: string;
          p_cuisine: string | null;
          p_schedule_type: string;
          p_service_date: string | null;
          p_weekdays: number[] | null;
          p_start_time: string;
          p_end_time: string;
          p_assignment_mode: string;
          p_cook_id: string | null;
          p_selected_dish_ids: string[];
          p_selected_extra_ids: string[];
        };
        Returns: string;
      };
      create_customer_booking_with_menu_and_party_size: {
        Args: {
          p_address_id: string;
          p_schedule_type: string;
          p_service_date: string | null;
          p_subscription_start_date: string | null;
          p_weekdays: number[] | null;
          p_start_time: string;
          p_assignment_mode: string;
          p_cook_id: string | null;
          p_selected_dish_ids: string[];
          p_selected_extra_ids: string[];
          p_party_size: number;
        };
        Returns: string;
      };
      find_available_cooks_for_reschedule: {
        Args: {
          p_booking_id: string;
          p_address_id: string;
          p_cuisine: string | null;
          p_schedule_type: string;
          p_service_date: string | null;
          p_subscription_start_date: string | null;
          p_weekdays: number[] | null;
          p_start_time: string;
          p_end_time: string;
        };
        Returns: {
          id: string;
          display_name: string;
          supported_cuisines: string[];
          service_postal_codes: string[];
          available_weekdays: number[];
          available_from: string;
          available_to: string;
        }[];
      };
      cancel_customer_booking: {
        Args: { p_booking_id: string };
        Returns: string;
      };
      reschedule_customer_booking: {
        Args: {
          p_booking_id: string;
          p_schedule_type: string;
          p_service_date: string | null;
          p_subscription_start_date: string | null;
          p_weekdays: number[] | null;
          p_start_time: string;
          p_assignment_mode: string;
          p_cook_id: string | null;
        };
        Returns: string;
      };
      ensure_customer_booking_visit: {
        Args: { p_booking_id: string; p_service_date: string };
        Returns: {
          visit_id: string;
          service_date: string;
          started_at: string | null;
          completed_at: string | null;
          start_otp: string | null;
          end_otp: string | null;
        }[];
      };
      get_started_visit_finish_code: {
        Args: { p_visit_id: string };
        Returns: string;
      };
      verify_cook_booking_visit_otp: {
        Args: {
          p_booking_id: string;
          p_service_date: string;
          p_phase: string;
          p_otp: string;
        };
        Returns: string;
      };
      mark_cook_booking_visit_arrived: {
        Args: { p_booking_id: string; p_service_date: string };
        Returns: string;
      };
      sync_food_catalogue: {
        Args: { p_catalogue: Json };
        Returns: undefined;
      };
      review_cook_application: {
        Args: {
          p_user_id: string;
          p_decision: string;
          p_reviewer_id: string;
          p_rejection_reason?: string | null;
        };
        Returns: undefined;
      };
      is_booking_service_area_ready: {
        Args: { p_postal_code: string };
        Returns: boolean;
      };
      get_customer_cook_profiles: {
        Args: { p_cook_ids: string[] };
        Returns: {
          id: string;
          display_name: string;
          supported_cuisines: string[];
          service_postal_codes: string[];
          available_weekdays: number[];
          available_from: string;
          available_to: string;
          evening_available_from: string | null;
          evening_available_to: string | null;
          can_cook_non_veg: boolean;
          experience_years: number | null;
          bio: string | null;
          completed_visits: number;
        }[];
      };
      update_cook_payout_percentage: {
        Args: { p_percentage: number; p_updated_by: string };
        Returns: number;
      };
      update_cook_profile: {
        Args: {
          p_full_name: string;
          p_experience_years: number | null;
          p_bio: string | null;
        };
        Returns: undefined;
      };
      update_cook_skills: {
        Args: {
          p_supported_cuisines: string[];
          p_can_cook_non_veg: boolean;
        };
        Returns: undefined;
      };
      update_cook_availability: {
        Args: {
          p_service_postal_codes: string[];
          p_available_weekdays: number[];
          p_available_from: string;
          p_available_to: string;
          p_evening_from: string;
          p_evening_to: string;
        };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
