export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];
export type CatalogueDietaryType = "vegetarian" | "egg" | "non_vegetarian";

export type Database = {
  public: {
    Tables: {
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
          created_at?: string;
        };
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
      booking_visits: {
        Row: {
          id: string;
          booking_id: string;
          service_date: string;
          arrived_at: string | null;
          started_at: string | null;
          completed_at: string | null;
          start_code_attempts: number;
          end_code_attempts: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          booking_id: string;
          service_date: string;
          arrived_at?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
          start_code_attempts?: number;
          end_code_attempts?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          booking_id?: string;
          service_date?: string;
          arrived_at?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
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
