export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      clients: {
        Row: {
          address: string | null
          client_name: string
          company_id: string
          contact_person: string | null
          created_at: string
          deleted_at: string | null
          email: string | null
          id: string
          notes: string | null
          phone: string | null
          postal_code: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          client_name: string
          company_id: string
          contact_person?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          client_name?: string
          company_id?: string
          contact_person?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string | null
          bank_details: string | null
          company_name: string
          created_at: string
          currency_code: string
          currency_symbol: string
          delivery_details: string | null
          email: string | null
          id: string
          invoice_prefix: string
          logo_url: string | null
          pdf_template: string
          phone: string | null
          postal_code: string | null
          quote_prefix: string
          seal_url: string | null
          signature_url: string | null
          symbol_position: string
          terms_conditions: string | null
          uen: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          address?: string | null
          bank_details?: string | null
          company_name: string
          created_at?: string
          currency_code?: string
          currency_symbol?: string
          delivery_details?: string | null
          email?: string | null
          id?: string
          invoice_prefix?: string
          logo_url?: string | null
          pdf_template?: string
          phone?: string | null
          postal_code?: string | null
          quote_prefix?: string
          seal_url?: string | null
          signature_url?: string | null
          symbol_position?: string
          terms_conditions?: string | null
          uen?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string | null
          bank_details?: string | null
          company_name?: string
          created_at?: string
          currency_code?: string
          currency_symbol?: string
          delivery_details?: string | null
          email?: string | null
          id?: string
          invoice_prefix?: string
          logo_url?: string | null
          pdf_template?: string
          phone?: string | null
          postal_code?: string | null
          quote_prefix?: string
          seal_url?: string | null
          signature_url?: string | null
          symbol_position?: string
          terms_conditions?: string | null
          uen?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      invoice_items: {
        Row: {
          amount: number
          description: string | null
          discount: number
          id: string
          invoice_id: string
          item_name: string
          notes: string | null
          quantity: number
          show_notes: boolean
          sort_order: number
          unit: string | null
          unit_price: number
        }
        Insert: {
          amount?: number
          description?: string | null
          discount?: number
          id?: string
          invoice_id: string
          item_name: string
          notes?: string | null
          quantity?: number
          show_notes?: boolean
          sort_order?: number
          unit?: string | null
          unit_price?: number
        }
        Update: {
          amount?: number
          description?: string | null
          discount?: number
          id?: string
          invoice_id?: string
          item_name?: string
          notes?: string | null
          quantity?: number
          show_notes?: boolean
          sort_order?: number
          unit?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_sequences: {
        Row: {
          company_id: string
          current_number: number
        }
        Insert: {
          company_id: string
          current_number?: number
        }
        Update: {
          company_id?: string
          current_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_sequences_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          additional_note: string | null
          balance_due: number
          client_id: string
          company_id: string
          contact_person: string | null
          created_at: string
          currency: string
          delivery: string | null
          discount: number
          due_date: string | null
          id: string
          images: string[]
          invoice_date: string
          invoice_number: string | null
          notes: string | null
          paid_amount: number
          pdf_template: string | null
          project_location: string | null
          quote_ref: string | null
          show_bank: boolean
          show_delivery: boolean
          show_seal: boolean
          show_signature: boolean
          show_status_stamp: boolean
          show_terms: boolean
          status: string
          subject: string | null
          subtotal: number
          terms: string | null
          total: number
          updated_at: string
        }
        Insert: {
          additional_note?: string | null
          balance_due?: number
          client_id: string
          company_id: string
          contact_person?: string | null
          created_at?: string
          currency?: string
          delivery?: string | null
          discount?: number
          due_date?: string | null
          id?: string
          images?: string[]
          invoice_date?: string
          invoice_number?: string | null
          notes?: string | null
          paid_amount?: number
          pdf_template?: string | null
          project_location?: string | null
          quote_ref?: string | null
          show_bank?: boolean
          show_delivery?: boolean
          show_seal?: boolean
          show_signature?: boolean
          show_status_stamp?: boolean
          show_terms?: boolean
          status?: string
          subject?: string | null
          subtotal?: number
          terms?: string | null
          total?: number
          updated_at?: string
        }
        Update: {
          additional_note?: string | null
          balance_due?: number
          client_id?: string
          company_id?: string
          contact_person?: string | null
          created_at?: string
          currency?: string
          delivery?: string | null
          discount?: number
          due_date?: string | null
          id?: string
          images?: string[]
          invoice_date?: string
          invoice_number?: string | null
          notes?: string | null
          paid_amount?: number
          pdf_template?: string | null
          project_location?: string | null
          quote_ref?: string | null
          show_bank?: boolean
          show_delivery?: boolean
          show_seal?: boolean
          show_signature?: boolean
          show_status_stamp?: boolean
          show_terms?: boolean
          status?: string
          subject?: string | null
          subtotal?: number
          terms?: string | null
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string
          payment_date: string
          payment_method: string
          reference_number: string | null
          remarks: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          invoice_id: string
          payment_date?: string
          payment_method: string
          reference_number?: string | null
          remarks?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          payment_date?: string
          payment_method?: string
          reference_number?: string | null
          remarks?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
        }
        Relationships: []
      }
      quote_items: {
        Row: {
          amount: number
          description: string | null
          discount: number
          id: string
          item_name: string
          notes: string | null
          quantity: number
          quote_id: string
          show_notes: boolean
          sort_order: number
          unit: string | null
          unit_price: number
        }
        Insert: {
          amount?: number
          description?: string | null
          discount?: number
          id?: string
          item_name: string
          notes?: string | null
          quantity?: number
          quote_id: string
          show_notes?: boolean
          sort_order?: number
          unit?: string | null
          unit_price?: number
        }
        Update: {
          amount?: number
          description?: string | null
          discount?: number
          id?: string
          item_name?: string
          notes?: string | null
          quantity?: number
          quote_id?: string
          show_notes?: boolean
          sort_order?: number
          unit?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_items_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_sequences: {
        Row: {
          company_id: string
          current_number: number
        }
        Insert: {
          company_id: string
          current_number?: number
        }
        Update: {
          company_id?: string
          current_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_sequences_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          additional_note: string | null
          client_id: string
          company_id: string
          contact_person: string | null
          created_at: string
          currency: string
          delivery: string | null
          discount: number
          expiry_date: string | null
          id: string
          images: string[]
          notes: string | null
          pdf_template: string | null
          project_location: string | null
          quote_date: string
          quote_number: string | null
          show_bank: boolean
          show_delivery: boolean
          show_seal: boolean
          show_signature: boolean
          show_status_stamp: boolean
          show_terms: boolean
          status: string
          subject: string | null
          subtotal: number
          terms: string | null
          total: number
          updated_at: string
        }
        Insert: {
          additional_note?: string | null
          client_id: string
          company_id: string
          contact_person?: string | null
          created_at?: string
          currency?: string
          delivery?: string | null
          discount?: number
          expiry_date?: string | null
          id?: string
          images?: string[]
          notes?: string | null
          pdf_template?: string | null
          project_location?: string | null
          quote_date?: string
          quote_number?: string | null
          show_bank?: boolean
          show_delivery?: boolean
          show_seal?: boolean
          show_signature?: boolean
          show_status_stamp?: boolean
          show_terms?: boolean
          status?: string
          subject?: string | null
          subtotal?: number
          terms?: string | null
          total?: number
          updated_at?: string
        }
        Update: {
          additional_note?: string | null
          client_id?: string
          company_id?: string
          contact_person?: string | null
          created_at?: string
          currency?: string
          delivery?: string | null
          discount?: number
          expiry_date?: string | null
          id?: string
          images?: string[]
          notes?: string | null
          pdf_template?: string | null
          project_location?: string | null
          quote_date?: string
          quote_number?: string | null
          show_bank?: boolean
          show_delivery?: boolean
          show_seal?: boolean
          show_signature?: boolean
          show_status_stamp?: boolean
          show_terms?: boolean
          status?: string
          subject?: string | null
          subtotal?: number
          terms?: string | null
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      convert_quote_to_invoice: { Args: { _quote_id: string }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_company_owner: { Args: { _company_id: string }; Returns: boolean }
      next_invoice_number: { Args: { _company_id: string }; Returns: string }
      next_quote_number: { Args: { _company_id: string }; Returns: string }
      recalc_invoice: { Args: { _invoice_id: string }; Returns: undefined }
      replace_invoice_items: {
        Args: { _invoice_id: string; _items: Json }
        Returns: undefined
      }
      replace_quote_items: {
        Args: { _items: Json; _quote_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
    },
  },
} as const
