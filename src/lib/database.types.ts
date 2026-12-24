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
          available_from: string | null;
          available_to: string | null;
          created_at: string;
          filled_at: string | null;
          id: string;
          is_in: boolean;
          max_budget: number | null;
          trip_id: string;
          user_id: string;
        };
        Insert: {
          available_from?: string | null;
          available_to?: string | null;
          created_at?: string;
          filled_at?: string | null;
          id?: string;
          is_in?: boolean;
          max_budget?: number | null;
          trip_id: string;
          user_id: string;
        };
        Update: {
          available_from?: string | null;
          available_to?: string | null;
          created_at?: string;
          filled_at?: string | null;
          id?: string;
          is_in?: boolean;
          max_budget?: number | null;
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
      packages: {
        Row: {
          country: string;
          created_at: string;
          depart_date: string;
          destination: string;
          flight_price: number;
          hotel_price: number;
          id: number;
          price_checked_at: string;
          return_date: string;
        };
        Insert: {
          country: string;
          created_at?: string;
          depart_date: string;
          destination: string;
          flight_price: number;
          hotel_price: number;
          id?: never;
          price_checked_at: string;
          return_date: string;
        };
        Update: {
          country?: string;
          created_at?: string;
          depart_date?: string;
          destination?: string;
          flight_price?: number;
          hotel_price?: number;
          id?: never;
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
          created_at: string;
          id: string;
          initial_idea: string | null;
          name: string;
          organizer_id: string;
          status: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          initial_idea?: string | null;
          name: string;
          organizer_id?: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          initial_idea?: string | null;
          name?: string;
          organizer_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "trips_organizer_id_fkey";
            columns: ["organizer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      respond_to_invitation: {
        Args: { p_accept: boolean; p_invitation_id: string };
        Returns: string;
      };
      username_available: { Args: { p_username: string }; Returns: boolean };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
