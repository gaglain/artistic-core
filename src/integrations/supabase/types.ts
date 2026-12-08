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
      activity_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: Json | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json | null
        }
        Relationships: []
      }
      billing_settings: {
        Row: {
          address_line1: string | null
          address_line2: string | null
          ape_code: string | null
          bank_name: string | null
          bic: string | null
          city: string | null
          company_name: string | null
          country: string | null
          created_at: string
          default_payment_terms_days: number | null
          default_tax_rate: number | null
          email: string | null
          footer_notes: string | null
          iban: string | null
          id: string
          invoice_next_number: number
          invoice_prefix: string
          invoice_terms: string | null
          late_payment_notice: string | null
          legal_form: string | null
          legal_mentions: string | null
          number_include_year: boolean
          number_padding: number
          phone: string | null
          postal_code: string | null
          quote_next_number: number
          quote_prefix: string
          quote_terms: string | null
          rcs: string | null
          reminder_first_delay_days: number
          reminder_interval_days: number
          reminder_max_count: number
          reminders_enabled: boolean
          share_capital: string | null
          siret: string | null
          updated_at: string
          user_id: string
          vat_number: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1?: string | null
          address_line2?: string | null
          ape_code?: string | null
          bank_name?: string | null
          bic?: string | null
          city?: string | null
          company_name?: string | null
          country?: string | null
          created_at?: string
          default_payment_terms_days?: number | null
          default_tax_rate?: number | null
          email?: string | null
          footer_notes?: string | null
          iban?: string | null
          id?: string
          invoice_next_number?: number
          invoice_prefix?: string
          invoice_terms?: string | null
          late_payment_notice?: string | null
          legal_form?: string | null
          legal_mentions?: string | null
          number_include_year?: boolean
          number_padding?: number
          phone?: string | null
          postal_code?: string | null
          quote_next_number?: number
          quote_prefix?: string
          quote_terms?: string | null
          rcs?: string | null
          reminder_first_delay_days?: number
          reminder_interval_days?: number
          reminder_max_count?: number
          reminders_enabled?: boolean
          share_capital?: string | null
          siret?: string | null
          updated_at?: string
          user_id: string
          vat_number?: string | null
          website?: string | null
        }
        Update: {
          address_line1?: string | null
          address_line2?: string | null
          ape_code?: string | null
          bank_name?: string | null
          bic?: string | null
          city?: string | null
          company_name?: string | null
          country?: string | null
          created_at?: string
          default_payment_terms_days?: number | null
          default_tax_rate?: number | null
          email?: string | null
          footer_notes?: string | null
          iban?: string | null
          id?: string
          invoice_next_number?: number
          invoice_prefix?: string
          invoice_terms?: string | null
          late_payment_notice?: string | null
          legal_form?: string | null
          legal_mentions?: string | null
          number_include_year?: boolean
          number_padding?: number
          phone?: string | null
          postal_code?: string | null
          quote_next_number?: number
          quote_prefix?: string
          quote_terms?: string | null
          rcs?: string | null
          reminder_first_delay_days?: number
          reminder_interval_days?: number
          reminder_max_count?: number
          reminders_enabled?: boolean
          share_capital?: string | null
          siret?: string | null
          updated_at?: string
          user_id?: string
          vat_number?: string | null
          website?: string | null
        }
        Relationships: []
      }
      client_recurrences: {
        Row: {
          active: boolean
          amount: number | null
          auto_invoice: boolean
          client_id: string
          created_at: string
          created_by: string | null
          currency: string | null
          description: string | null
          end_date: string | null
          frequency: string
          id: string
          interval_months: number
          label: string
          next_run_date: string | null
          notes: string | null
          start_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount?: number | null
          auto_invoice?: boolean
          client_id: string
          created_at?: string
          created_by?: string | null
          currency?: string | null
          description?: string | null
          end_date?: string | null
          frequency?: string
          id?: string
          interval_months?: number
          label: string
          next_run_date?: string | null
          notes?: string | null
          start_date?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          amount?: number | null
          auto_invoice?: boolean
          client_id?: string
          created_at?: string
          created_by?: string | null
          currency?: string | null
          description?: string | null
          end_date?: string | null
          frequency?: string
          id?: string
          interval_months?: number
          label?: string
          next_run_date?: string | null
          notes?: string | null
          start_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_recurrences_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          bic: string | null
          billing_address: string | null
          billing_address_line1: string | null
          billing_address_line2: string | null
          billing_city: string | null
          billing_country: string | null
          billing_postal_code: string | null
          company_id: string | null
          created_at: string
          created_by: string | null
          default_hourly_rate: number | null
          iban: string | null
          id: string
          legal_name: string | null
          name: string
          notes: string | null
          payment_terms_days: number | null
          portal_user_id: string | null
          primary_contact_email: string | null
          primary_contact_phone: string | null
          sector: string | null
          shipping_address_line1: string | null
          shipping_address_line2: string | null
          shipping_city: string | null
          shipping_country: string | null
          shipping_postal_code: string | null
          siret: string | null
          slug: string | null
          status: string
          tags: string[] | null
          umbrella_fee_percent: number
          updated_at: string
          uses_umbrella: boolean
          vat_number: string | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          bic?: string | null
          billing_address?: string | null
          billing_address_line1?: string | null
          billing_address_line2?: string | null
          billing_city?: string | null
          billing_country?: string | null
          billing_postal_code?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          default_hourly_rate?: number | null
          iban?: string | null
          id?: string
          legal_name?: string | null
          name: string
          notes?: string | null
          payment_terms_days?: number | null
          portal_user_id?: string | null
          primary_contact_email?: string | null
          primary_contact_phone?: string | null
          sector?: string | null
          shipping_address_line1?: string | null
          shipping_address_line2?: string | null
          shipping_city?: string | null
          shipping_country?: string | null
          shipping_postal_code?: string | null
          siret?: string | null
          slug?: string | null
          status?: string
          tags?: string[] | null
          umbrella_fee_percent?: number
          updated_at?: string
          uses_umbrella?: boolean
          vat_number?: string | null
          website?: string | null
        }
        Update: {
          bic?: string | null
          billing_address?: string | null
          billing_address_line1?: string | null
          billing_address_line2?: string | null
          billing_city?: string | null
          billing_country?: string | null
          billing_postal_code?: string | null
          company_id?: string | null
          created_at?: string
          created_by?: string | null
          default_hourly_rate?: number | null
          iban?: string | null
          id?: string
          legal_name?: string | null
          name?: string
          notes?: string | null
          payment_terms_days?: number | null
          portal_user_id?: string | null
          primary_contact_email?: string | null
          primary_contact_phone?: string | null
          sector?: string | null
          shipping_address_line1?: string | null
          shipping_address_line2?: string | null
          shipping_city?: string | null
          shipping_country?: string | null
          shipping_postal_code?: string | null
          siret?: string | null
          slug?: string | null
          status?: string
          tags?: string[] | null
          umbrella_fee_percent?: number
          updated_at?: string
          uses_umbrella?: boolean
          vat_number?: string | null
          website?: string | null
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
          created_at: string
          created_by: string | null
          id: string
          industry: string | null
          name: string
          notes: string | null
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          industry?: string | null
          name: string
          notes?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          industry?: string | null
          name?: string
          notes?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      contacts: {
        Row: {
          client_id: string | null
          company_id: string | null
          contact_role: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          is_primary: boolean
          notes: string | null
          phone: string | null
          role_title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          company_id?: string | null
          contact_role?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          is_primary?: boolean
          notes?: string | null
          phone?: string | null
          role_title?: string | null
          updated_at?: string
        }
        Update: {
          client_id?: string | null
          company_id?: string | null
          contact_role?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          is_primary?: boolean
          notes?: string | null
          phone?: string | null
          role_title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      content_blocks: {
        Row: {
          block_key: string
          data: NonNullable<Json>
          id: string
          is_published: boolean
          page: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_key: string
          data?: NonNullable<Json>
          id?: string
          is_published?: boolean
          page: string
          updated_at?: string
        }
        Update: {
          block_key?: string
          data?: NonNullable<Json>
          id?: string
          is_published?: boolean
          page?: string
          updated_at?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          category: string | null
          client_id: string | null
          created_at: string
          id: string
          is_current_version: boolean
          is_shared_with_client: boolean
          mime_type: string | null
          name: string
          parent_document_id: string | null
          project_id: string | null
          size_bytes: number | null
          storage_path: string
          task_id: string | null
          uploaded_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          is_current_version?: boolean
          is_shared_with_client?: boolean
          mime_type?: string | null
          name: string
          parent_document_id?: string | null
          project_id?: string | null
          size_bytes?: number | null
          storage_path: string
          task_id?: string | null
          uploaded_by?: string | null
          version?: number
        }
        Update: {
          category?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          is_current_version?: boolean
          is_shared_with_client?: boolean
          mime_type?: string | null
          name?: string
          parent_document_id?: string | null
          project_id?: string | null
          size_bytes?: number | null
          storage_path?: string
          task_id?: string | null
          uploaded_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_parent_document_id_fkey"
            columns: ["parent_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          body_html: string
          category: string | null
          created_at: string
          id: string
          name: string
          notes: string | null
          subject: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body_html?: string
          category?: string | null
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          subject?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          body_html?: string
          category?: string | null
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          subject?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          id: string
          incurred_on: string
          label: string
          notes: string | null
          project_id: string | null
          receipt_url: string | null
          vendor: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          category?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          incurred_on?: string
          label: string
          notes?: string | null
          project_id?: string | null
          receipt_url?: string | null
          vendor?: string | null
        }
        Update: {
          amount?: number
          category?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          incurred_on?: string
          label?: string
          notes?: string | null
          project_id?: string | null
          receipt_url?: string | null
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      google_calendar_sync: {
        Row: {
          calendar_id: string
          id: boolean
          last_full_sync_at: string | null
          sync_token: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calendar_id?: string
          id?: boolean
          last_full_sync_at?: string | null
          sync_token?: string | null
          updated_at?: string
        }
        Update: {
          calendar_id?: string
          id?: boolean
          last_full_sync_at?: string | null
          sync_token?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      inbound_emails: {
        Row: {
          attachments: NonNullable<Json>
          body_html: string | null
          body_text: string | null
          client_id: string | null
          created_at: string
          deleted_at: string | null
          direction: string
          from_email: string
          from_name: string | null
          id: string
          in_reply_to: string | null
          is_archived: boolean
          is_read: boolean
          mailbox_folder: string
          message_id: string | null
          project_id: string | null
          raw_storage_path: string | null
          received_at: string
          reference_ids: string[]
          sent_synced: boolean
          subject: string | null
          to_email: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          body_html?: string | null
          body_text?: string | null
          client_id?: string | null
          created_at?: string
          deleted_at?: string | null
          direction?: string
          from_email: string
          from_name?: string | null
          id?: string
          in_reply_to?: string | null
          is_archived?: boolean
          is_read?: boolean
          mailbox_folder?: string
          message_id?: string | null
          project_id?: string | null
          raw_storage_path?: string | null
          received_at?: string
          reference_ids?: string[]
          sent_synced?: boolean
          subject?: string | null
          to_email?: string | null
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          body_html?: string | null
          body_text?: string | null
          client_id?: string | null
          created_at?: string
          deleted_at?: string | null
          direction?: string
          from_email?: string
          from_name?: string | null
          id?: string
          in_reply_to?: string | null
          is_archived?: boolean
          is_read?: boolean
          mailbox_folder?: string
          message_id?: string | null
          project_id?: string | null
          raw_storage_path?: string | null
          received_at?: string
          reference_ids?: string[]
          sent_synced?: boolean
          subject?: string | null
          to_email?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inbound_emails_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inbound_emails_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          description: string
          discount_percent: number
          id: string
          invoice_id: string
          position: number
          quantity: number
          tax_rate: number
          total: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          description: string
          discount_percent?: number
          id?: string
          invoice_id: string
          position?: number
          quantity?: number
          tax_rate?: number
          total?: number
          unit_price?: number
        }
        Update: {
          description?: string
          discount_percent?: number
          id?: string
          invoice_id?: string
          position?: number
          quantity?: number
          tax_rate?: number
          total?: number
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
      invoices: {
        Row: {
          client_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          discount_amount: number
          discount_type: string
          discount_value: number
          due_date: string | null
          external_ref: string | null
          id: string
          issue_date: string
          kind: string
          last_reminder_at: string | null
          notes: string | null
          number: string | null
          paid_at: string | null
          pdf_filename: string | null
          pdf_path: string | null
          project_id: string | null
          reminder_count: number
          status: string
          subtotal: number
          tax_amount: number
          tax_rate: number
          total: number
          umbrella_fee_percent: number
          updated_at: string
          uses_umbrella: boolean
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          discount_amount?: number
          discount_type?: string
          discount_value?: number
          due_date?: string | null
          external_ref?: string | null
          id?: string
          issue_date?: string
          kind?: string
          last_reminder_at?: string | null
          notes?: string | null
          number?: string | null
          paid_at?: string | null
          pdf_filename?: string | null
          pdf_path?: string | null
          project_id?: string | null
          reminder_count?: number
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          total?: number
          umbrella_fee_percent?: number
          updated_at?: string
          uses_umbrella?: boolean
        }
        Update: {
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          discount_amount?: number
          discount_type?: string
          discount_value?: number
          due_date?: string | null
          external_ref?: string | null
          id?: string
          issue_date?: string
          kind?: string
          last_reminder_at?: string | null
          notes?: string | null
          number?: string | null
          paid_at?: string | null
          pdf_filename?: string | null
          pdf_path?: string | null
          project_id?: string | null
          reminder_count?: number
          status?: string
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          total?: number
          umbrella_fee_percent?: number
          updated_at?: string
          uses_umbrella?: boolean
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
            foreignKeyName: "invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          activity_type: string | null
          company: string | null
          created_at: string
          email: string
          full_name: string
          id: string
          message: string
          phone: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          activity_type?: string | null
          company?: string | null
          created_at?: string
          email: string
          full_name: string
          id?: string
          message: string
          phone?: string | null
          status?: string
        }
        Update: {
          activity_type?: string | null
          company?: string | null
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          message?: string
          phone?: string | null
          status?: string
        }
        Relationships: []
      }
      meetings: {
        Row: {
          action_items: Json | null
          attendees: string[] | null
          blockers: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          decisions: string | null
          end_at: string | null
          google_calendar_id: string | null
          google_event_id: string | null
          id: string
          last_synced_at: string | null
          location: string | null
          meeting_url: string | null
          project_id: string | null
          raw_notes: string | null
          scheduled_at: string | null
          summary: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_items?: Json | null
          attendees?: string[] | null
          blockers?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          decisions?: string | null
          end_at?: string | null
          google_calendar_id?: string | null
          google_event_id?: string | null
          id?: string
          last_synced_at?: string | null
          location?: string | null
          meeting_url?: string | null
          project_id?: string | null
          raw_notes?: string | null
          scheduled_at?: string | null
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          action_items?: Json | null
          attendees?: string[] | null
          blockers?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          decisions?: string | null
          end_at?: string | null
          google_calendar_id?: string | null
          google_event_id?: string | null
          id?: string
          last_synced_at?: string | null
          location?: string | null
          meeting_url?: string | null
          project_id?: string | null
          raw_notes?: string | null
          scheduled_at?: string | null
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meetings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          client_id: string | null
          created_at: string
          document_id: string | null
          id: string
          kind: string
          project_id: string | null
          sender_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          client_id?: string | null
          created_at?: string
          document_id?: string | null
          id?: string
          kind?: string
          project_id?: string | null
          sender_id?: string | null
        }
        Update: {
          body?: string
          client_id?: string | null
          created_at?: string
          document_id?: string | null
          id?: string
          kind?: string
          project_id?: string | null
          sender_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          notify_invoice: boolean
          notify_lead: boolean
          notify_validation: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          notify_invoice?: boolean
          notify_lead?: boolean
          notify_validation?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          notify_invoice?: boolean
          notify_lead?: boolean
          notify_validation?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          is_read: boolean
          kind: string | null
          link: string | null
          pushed_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          kind?: string | null
          link?: string | null
          pushed_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          is_read?: boolean
          kind?: string | null
          link?: string | null
          pushed_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      opportunities: {
        Row: {
          activity_type: string | null
          amount: number | null
          client_id: string | null
          company_id: string | null
          created_at: string
          expected_close_date: string | null
          id: string
          notes: string | null
          owner_id: string | null
          probability: number | null
          source: string | null
          stage: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_type?: string | null
          amount?: number | null
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          expected_close_date?: string | null
          id?: string
          notes?: string | null
          owner_id?: string | null
          probability?: number | null
          source?: string | null
          stage?: string
          title: string
          updated_at?: string
        }
        Update: {
          activity_type?: string | null
          amount?: number | null
          client_id?: string | null
          company_id?: string | null
          created_at?: string
          expected_close_date?: string | null
          id?: string
          notes?: string | null
          owner_id?: string | null
          probability?: number | null
          source?: string | null
          stage?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "opportunities_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "opportunities_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      page_sections: {
        Row: {
          block_type: string
          created_at: string
          data: NonNullable<Json>
          id: string
          is_published: boolean
          page: string
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_type: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          is_published?: boolean
          page: string
          position?: number
          updated_at?: string
        }
        Update: {
          block_type?: string
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          is_published?: boolean
          page?: string
          position?: number
          updated_at?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string
          method: string | null
          notes: string | null
          paid_on: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          invoice_id: string
          method?: string | null
          notes?: string | null
          paid_on?: string
          reference?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          method?: string | null
          notes?: string | null
          paid_on?: string
          reference?: string | null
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
      portfolio_projects: {
        Row: {
          activity_type: string | null
          client_name: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          gallery: Json | null
          id: string
          is_published: boolean
          position: number | null
          results: string | null
          sector: string | null
          slug: string
          source_project_id: string | null
          subtitle: string | null
          tags: string[] | null
          title: string
          updated_at: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          activity_type?: string | null
          client_name?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          gallery?: Json | null
          id?: string
          is_published?: boolean
          position?: number | null
          results?: string | null
          sector?: string | null
          slug: string
          source_project_id?: string | null
          subtitle?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string
          year?: number | null
        }
        Update: {
          activity_type?: string | null
          client_name?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          gallery?: Json | null
          id?: string
          is_published?: boolean
          position?: number | null
          results?: string | null
          sector?: string | null
          slug?: string
          source_project_id?: string | null
          subtitle?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "portfolio_projects_source_project_id_fkey"
            columns: ["source_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          company: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          company?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          company?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      project_phases: {
        Row: {
          completed_at: string | null
          created_at: string
          due_date: string | null
          id: string
          name: string
          position: number
          project_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          name: string
          position?: number
          project_id: string
          status?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          id?: string
          name?: string
          position?: number
          project_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_phases_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_reviews: {
        Row: {
          comment: string | null
          created_at: string
          decision: string
          document_id: string | null
          id: string
          project_id: string
          reviewer_id: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          decision: string
          document_id?: string | null
          id?: string
          project_id: string
          reviewer_id?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          decision?: string
          document_id?: string | null
          id?: string
          project_id?: string
          reviewer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_reviews_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_reviews_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          activity_type: string | null
          brief: string | null
          budget: number | null
          client_id: string | null
          cover_url: string | null
          created_at: string
          created_by: string | null
          default_hourly_rate: number | null
          delivered_at: string | null
          due_date: string | null
          id: string
          is_public: boolean
          opportunity_id: string | null
          published_at: string | null
          slug: string | null
          start_date: string | null
          status: string
          time_reset_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_type?: string | null
          brief?: string | null
          budget?: number | null
          client_id?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          default_hourly_rate?: number | null
          delivered_at?: string | null
          due_date?: string | null
          id?: string
          is_public?: boolean
          opportunity_id?: string | null
          published_at?: string | null
          slug?: string | null
          start_date?: string | null
          status?: string
          time_reset_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          activity_type?: string | null
          brief?: string | null
          budget?: number | null
          client_id?: string | null
          cover_url?: string | null
          created_at?: string
          created_by?: string | null
          default_hourly_rate?: number | null
          delivered_at?: string | null
          due_date?: string | null
          id?: string
          is_public?: boolean
          opportunity_id?: string | null
          published_at?: string | null
          slug?: string | null
          start_date?: string | null
          status?: string
          time_reset_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          created_at: string
          id: string
          last_seen_at: string
          token: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_seen_at?: string
          token: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_seen_at?: string
          token?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      services: {
        Row: {
          activity_type: string
          created_at: string
          icon: string | null
          id: string
          is_published: boolean
          long_description: string | null
          position: number | null
          short_description: string | null
          slug: string
          starting_price: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          created_at?: string
          icon?: string | null
          id?: string
          is_published?: boolean
          long_description?: string | null
          position?: number | null
          short_description?: string | null
          slug: string
          starting_price?: number | null
          title: string
        }
        Update: {
          activity_type?: string
          created_at?: string
          icon?: string | null
          id?: string
          is_published?: boolean
          long_description?: string | null
          position?: number | null
          short_description?: string | null
          slug?: string
          starting_price?: number | null
          title?: string
        }
        Relationships: []
      }
      social_posts: {
        Row: {
          campaign: string | null
          caption: string | null
          client_id: string | null
          created_at: string
          created_by: string | null
          id: string
          media_urls: Json | null
          network: string
          post_type: string | null
          project_id: string | null
          published_at: string | null
          scheduled_for: string | null
          status: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign?: string | null
          caption?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          media_urls?: Json | null
          network: string
          post_type?: string | null
          project_id?: string | null
          published_at?: string | null
          scheduled_for?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          campaign?: string | null
          caption?: string | null
          client_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          media_urls?: Json | null
          network?: string
          post_type?: string | null
          project_id?: string | null
          published_at?: string | null
          scheduled_for?: string | null
          status?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      task_time_entries: {
        Row: {
          client_id: string | null
          created_at: string
          id: string
          label: string | null
          minutes: number
          note: string | null
          occurred_on: string
          project_id: string | null
          task_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          created_at?: string
          id?: string
          label?: string | null
          minutes: number
          note?: string | null
          occurred_on?: string
          project_id?: string | null
          task_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          client_id?: string | null
          created_at?: string
          id?: string
          label?: string | null
          minutes?: number
          note?: string | null
          occurred_on?: string
          project_id?: string | null
          task_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_time_entries_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_time_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_time_entries_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assignee_id: string | null
          client_id: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          estimated_minutes: number | null
          hourly_rate: number | null
          id: string
          is_recurring: boolean
          notion_page_id: string | null
          parent_task_id: string | null
          priority: string
          project_id: string | null
          recurrence_rule: string | null
          status: string
          tags: string[] | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          estimated_minutes?: number | null
          hourly_rate?: number | null
          id?: string
          is_recurring?: boolean
          notion_page_id?: string | null
          parent_task_id?: string | null
          priority?: string
          project_id?: string | null
          recurrence_rule?: string | null
          status?: string
          tags?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          client_id?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          estimated_minutes?: number | null
          hourly_rate?: number | null
          id?: string
          is_recurring?: boolean
          notion_page_id?: string | null
          parent_task_id?: string | null
          priority?: string
          project_id?: string | null
          recurrence_rule?: string | null
          status?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_parent_task_id_fkey"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          author_name: string
          author_role: string | null
          avatar_url: string | null
          company: string | null
          created_at: string
          id: string
          is_published: boolean
          position: number | null
          quote: string
        }
        ComputedFields: never
        Insert: {
          author_name: string
          author_role?: string | null
          avatar_url?: string | null
          company?: string | null
          created_at?: string
          id?: string
          is_published?: boolean
          position?: number | null
          quote: string
        }
        Update: {
          author_name?: string
          author_role?: string | null
          avatar_url?: string | null
          company?: string | null
          created_at?: string
          id?: string
          is_published?: boolean
          position?: number | null
          quote?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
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
      [_ in never]: never
    }
    Enums: {
      app_role: "admin" | "collaborator" | "accountant" | "viewer" | "client"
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
      app_role: ["admin", "collaborator", "accountant", "viewer", "client"],
    },
  },
} as const
