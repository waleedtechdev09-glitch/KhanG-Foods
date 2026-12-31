export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      categories: Table<
        {
          id: number;
          owner_id: string;
          name: string;
          sort_order: number;
          created_at: string;
        },
        {
          id?: number;
          owner_id: string;
          name: string;
          sort_order?: number;
          created_at?: string;
        },
        {
          id?: number;
          owner_id?: string;
          name?: string;
          sort_order?: number;
          created_at?: string;
        }
      >;
      products: Table<
        {
          id: number;
          owner_id: string;
          name: string;
          category: string;
          price: number;
          pricing: string;
          image_url: string | null;
          description: string;
          created_at: string;
        },
        {
          id?: number;
          owner_id: string;
          name: string;
          category: string;
          price: number;
          pricing: string;
          image_url?: string | null;
          description?: string;
          created_at?: string;
        },
        {
          id?: number;
          owner_id?: string;
          name?: string;
          category?: string;
          price?: number;
          pricing?: string;
          image_url?: string | null;
          description?: string;
          created_at?: string;
        }
      >;
      restaurant_settings: Table<
        {
          owner_id: string;
          name: string;
          address: string;
          phone: string;
          footer: string;
          logo_url: string | null;
          next_invoice_number: number;
          invoice_prefix: string;
          currency: string;
          updated_at: string;
        },
        {
          owner_id: string;
          name?: string;
          address?: string;
          phone?: string;
          footer?: string;
          logo_url?: string | null;
          next_invoice_number?: number;
          invoice_prefix?: string;
          currency?: string;
          updated_at?: string;
        },
        {
          owner_id?: string;
          name?: string;
          address?: string;
          phone?: string;
          footer?: string;
          logo_url?: string | null;
          next_invoice_number?: number;
          invoice_prefix?: string;
          currency?: string;
          updated_at?: string;
        }
      >;
      sales: Table<
        {
          id: number;
          owner_id: string;
          invoice: string;
          customer: string;
          created_at: string;
          subtotal: number;
          discount: number;
          amount: number;
          method: string;
          cash_received: number;
          change: number;
          items: Json;
          waiter_name: string | null;
          table_number: string | null;
          status: string;
        },
        {
          id?: number;
          owner_id: string;
          invoice?: string;
          customer: string;
          created_at?: string;
          subtotal: number;
          discount: number;
          amount: number;
          method: string;
          cash_received: number;
          change: number;
          items: Json;
          waiter_name?: string | null;
          table_number?: string | null;
          status?: string;
        },
        {
          id?: number;
          owner_id?: string;
          invoice?: string;
          customer?: string;
          created_at?: string;
          subtotal?: number;
          discount?: number;
          amount?: number;
          method?: string;
          cash_received?: number;
          change?: number;
          items?: Json;
          waiter_name?: string | null;
          table_number?: string | null;
          status?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
