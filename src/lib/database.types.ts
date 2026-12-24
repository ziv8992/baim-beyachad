// Generated from the Supabase schema (public). Regenerate after a migration.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      invitations: {
        Row: {
          created_at: string;
          id: string;
          invited_by: string;
          invited_user: string;
          responded_at: string | null;
          status: string;
          trip_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          invited_by?: string;
          invited_user: string;
          responded_at?: string | null;
          status?: string;
          trip_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          invited_by?: string;
          invited_user?: string;
          responded_at?: string | null;
          status?: string;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invitations_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invitations_invited_user_fkey";
            columns: ["invited_user"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invitations_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      members: {
        Row: {
          budget_max: number | null;
          budget_min: number | null;
          created_at: string;
          filled_at: string | null;
          id: string;
          trip_id: string;
          user_id: string;
        };
        Insert: {
          budget_max?: number | null;
          budget_min?: number | null;
          created_at?: string;
          filled_at?: string | null;
          id?: string;
          trip_id: string;
          user_id: string;
        };
        Update: {
          budget_max?: number | null;
          budget_min?: number | null;
          created_at?: string;
          filled_at?: string | null;
          id?: string;
          trip_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "members_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      member_windows: {
        Row: {
          created_at: string;
          end_date: string;
          id: string;
          member_id: string;
          start_date: string;
        };
        Insert: {
          created_at?: string;
          end_date: string;
          id?: string;
          member_id: string;
          start_date: string;
        };
        Update: {
          created_at?: string;
          end_date?: string;
          id?: string;
          member_id?: string;
          start_date?: string;
        };
        Relationships: [
          {
            foreignKeyName: "member_windows_member_id_fkey";
            columns: ["member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["id"];
          },
        ];
      };
      packages: {
        Row: {
          country: string;
          created_at: string;
          depart_date: string;
          destination: string;
          destination_code: string | null;
          flight_link: string | null;
          hotel_link: string | null;
          hotel_name: string | null;
          hotel_rating: number | null;
          hotel_token: string | null;
          flight_price: number;
          hotel_price: number;
          id: number;
          is_test: boolean;
          price_checked_at: string;
          return_date: string;
        };
        Insert: {
          country: string;
          created_at?: string;
          depart_date: string;
          destination: string;
          destination_code?: string | null;
          flight_link?: string | null;
          hotel_link?: string | null;
          hotel_name?: string | null;
          hotel_rating?: number | null;
          hotel_token?: string | null;
          flight_price: number;
          hotel_price: number;
          id?: never;
          is_test?: boolean;
          price_checked_at: string;
          return_date: string;
        };
        Update: {
          country?: string;
          created_at?: string;
          depart_date?: string;
          destination?: string;
          destination_code?: string | null;
          flight_link?: string | null;
          hotel_link?: string | null;
          hotel_name?: string | null;
          hotel_rating?: number | null;
          hotel_token?: string | null;
          flight_price?: number;
          hotel_price?: number;
          id?: never;
          is_test?: boolean;
          price_checked_at?: string;
          return_date?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          id: string;
          username: string;
        };
        Insert: {
          created_at?: string;
          display_name: string;
          id: string;
          username: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          id?: string;
          username?: string;
        };
        Relationships: [];
      };
      recommendations: {
        Row: {
          clicked: boolean;
          created_at: string;
          explanation: string | null;
          id: string;
          check_status: string | null;
          flight_booking_url: string | null;
          flight_info: Json | null;
          hotel_booking_url: string | null;
          live_flight_price: number | null;
          live_hotel_price: number | null;
          live_price: number | null;
          live_price_checked_at: string | null;
          matching_count: number;
          package_id: number;
          trip_id: string;
        };
        Insert: {
          clicked?: boolean;
          created_at?: string;
          explanation?: string | null;
          id?: string;
          check_status?: string | null;
          flight_booking_url?: string | null;
          flight_info?: Json | null;
          hotel_booking_url?: string | null;
          live_flight_price?: number | null;
          live_hotel_price?: number | null;
          live_price?: number | null;
          live_price_checked_at?: string | null;
          matching_count: number;
          package_id: number;
          trip_id: string;
        };
        Update: {
          clicked?: boolean;
          created_at?: string;
          explanation?: string | null;
          id?: string;
          check_status?: string | null;
          flight_booking_url?: string | null;
          flight_info?: Json | null;
          hotel_booking_url?: string | null;
          live_flight_price?: number | null;
          live_hotel_price?: number | null;
          live_price?: number | null;
          live_price_checked_at?: string | null;
          matching_count?: number;
          package_id?: number;
          trip_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recommendations_package_id_fkey";
            columns: ["package_id"];
            isOneToOne: false;
            referencedRelation: "packages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recommendations_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
        ];
      };
      trips: {
        Row: {
          chosen_at: string | null;
          chosen_package_id: number | null;
          created_at: string;
          id: string;
          initial_idea: string | null;
          name: string;
          organizer_id: string;
          status: string;
        };
        Insert: {
          chosen_at?: string | null;
          chosen_package_id?: number | null;
          created_at?: string;
          id?: string;
          initial_idea?: string | null;
          name: string;
          organizer_id?: string;
          status?: string;
        };
        Update: {
          chosen_at?: string | null;
          chosen_package_id?: number | null;
          created_at?: string;
          id?: string;
          initial_idea?: string | null;
          name?: string;
          organizer_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trips_chosen_package_id_fkey";
            columns: ["chosen_package_id"];
            isOneToOne: false;
            referencedRelation: "packages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "trips_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      votes: {
        Row: {
          is_in: boolean;
          package_id: number;
          trip_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          is_in?: boolean;
          package_id: number;
          trip_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          is_in?: boolean;
          package_id?: number;
          trip_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "votes_package_id_fkey";
            columns: ["package_id"];
            isOneToOne: false;
            referencedRelation: "packages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "votes_trip_id_fkey";
            columns: ["trip_id"];
            isOneToOne: false;
            referencedRelation: "trips";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "votes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      choose_package: {
        Args: { p_package_id: number | null; p_trip_id: string };
        Returns: undefined;
      };
      respond_to_invitation: {
        Args: { p_accept: boolean; p_invitation_id: string };
        Returns: string;
      };
      save_my_constraints: {
        Args: { p_budget_max: number; p_budget_min: number; p_trip_id: string; p_windows: Json };
        Returns: undefined;
      };
      set_my_vote: {
        Args: { p_is_in: boolean; p_package_id: number; p_trip_id: string };
        Returns: undefined;
      };
      server_cleanup_packages: { Args: { p_secret: string }; Returns: Json };
      server_count_requests: {
        Args: { p_add: number; p_period: string; p_provider: string; p_secret: string };
        Returns: number;
      };
      server_save_live_check: {
        Args: { p_check: Json; p_package_id: number; p_secret: string; p_trip_id: string };
        Returns: undefined;
      };
      server_upsert_packages: { Args: { p_rows: Json; p_secret: string }; Returns: number };
      username_available: { Args: { p_username: string }; Returns: boolean };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
