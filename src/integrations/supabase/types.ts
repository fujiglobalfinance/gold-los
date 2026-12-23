export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          after_data: Json | null;
          before_data: Json | null;
          created_at: string;
          entity: string;
          entity_id: string | null;
          id: string;
          ip_address: string | null;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          after_data?: Json | null;
          before_data?: Json | null;
          created_at?: string;
          entity: string;
          entity_id?: string | null;
          id?: string;
          ip_address?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          after_data?: Json | null;
          before_data?: Json | null;
          created_at?: string;
          entity?: string;
          entity_id?: string | null;
          id?: string;
          ip_address?: string | null;
        };
        Relationships: [];
      };
      bank_master: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          short_code: string | null;
          status: Database["public"]["Enums"]["record_status"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          short_code?: string | null;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          short_code?: string | null;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      branch_master: {
        Row: {
          city: string | null;
          code: string;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          state: string | null;
          status: Database["public"]["Enums"]["record_status"];
          updated_at: string;
        };
        Insert: {
          city?: string | null;
          code: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          state?: string | null;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
        };
        Update: {
          city?: string | null;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          state?: string | null;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      charge_master: {
        Row: {
          charge_type: Database["public"]["Enums"]["charge_type"];
          created_at: string;
          created_by: string | null;
          deduct_at_disbursement: boolean;
          id: string;
          name: string;
          status: Database["public"]["Enums"]["record_status"];
          updated_at: string;
          value: number;
        };
        Insert: {
          charge_type?: Database["public"]["Enums"]["charge_type"];
          created_at?: string;
          created_by?: string | null;
          deduct_at_disbursement?: boolean;
          id?: string;
          name: string;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
          value?: number;
        };
        Update: {
          charge_type?: Database["public"]["Enums"]["charge_type"];
          created_at?: string;
          created_by?: string | null;
          deduct_at_disbursement?: boolean;
          id?: string;
          name?: string;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
          value?: number;
        };
        Relationships: [];
      };
      customer_addresses: {
        Row: {
          address_type: string;
          city: string | null;
          created_at: string;
          customer_id: string;
          district: string | null;
          id: string;
          landmark: string | null;
          line1: string | null;
          line2: string | null;
          pincode: string | null;
          state: string | null;
          updated_at: string;
        };
        Insert: {
          address_type?: string;
          city?: string | null;
          created_at?: string;
          customer_id: string;
          district?: string | null;
          id?: string;
          landmark?: string | null;
          line1?: string | null;
          line2?: string | null;
          pincode?: string | null;
          state?: string | null;
          updated_at?: string;
        };
        Update: {
          address_type?: string;
          city?: string | null;
          created_at?: string;
          customer_id?: string;
          district?: string | null;
          id?: string;
          landmark?: string | null;
          line1?: string | null;
          line2?: string | null;
          pincode?: string | null;
          state?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_addresses_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_kyc: {
        Row: {
          created_at: string;
          customer_id: string;
          document_name: string | null;
          document_number: string | null;
          document_type: string;
          extra: Json;
          file_path: string | null;
          id: string;
          updated_at: string;
          verification_status: Database["public"]["Enums"]["kyc_status"];
          verified_at: string | null;
          verified_by: string | null;
        };
        Insert: {
          created_at?: string;
          customer_id: string;
          document_name?: string | null;
          document_number?: string | null;
          document_type: string;
          extra?: Json;
          file_path?: string | null;
          id?: string;
          updated_at?: string;
          verification_status?: Database["public"]["Enums"]["kyc_status"];
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          document_name?: string | null;
          document_number?: string | null;
          document_type?: string;
          extra?: Json;
          file_path?: string | null;
          id?: string;
          updated_at?: string;
          verification_status?: Database["public"]["Enums"]["kyc_status"];
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "customer_kyc_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      customers: {
        Row: {
          created_at: string;
          created_by: string | null;
          date_of_birth: string | null;
          education: string | null;
          father_name: string | null;
          first_name: string;
          gender: Database["public"]["Enums"]["gender_type"] | null;
          id: string;
          last_name: string | null;
          marital_status: Database["public"]["Enums"]["marital_status"] | null;
          middle_name: string | null;
          mobile: string;
          mother_name: string | null;
          occupation_type: string | null;
          photo_path: string | null;
          purpose_of_loan: string | null;
          purpose_other: string | null;
          spouse_name: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          date_of_birth?: string | null;
          education?: string | null;
          father_name?: string | null;
          first_name: string;
          gender?: Database["public"]["Enums"]["gender_type"] | null;
          id?: string;
          last_name?: string | null;
          marital_status?: Database["public"]["Enums"]["marital_status"] | null;
          middle_name?: string | null;
          mobile: string;
          mother_name?: string | null;
          occupation_type?: string | null;
          photo_path?: string | null;
          purpose_of_loan?: string | null;
          purpose_other?: string | null;
          spouse_name?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          date_of_birth?: string | null;
          education?: string | null;
          father_name?: string | null;
          first_name?: string;
          gender?: Database["public"]["Enums"]["gender_type"] | null;
          id?: string;
          last_name?: string | null;
          marital_status?: Database["public"]["Enums"]["marital_status"] | null;
          middle_name?: string | null;
          mobile?: string;
          mother_name?: string | null;
          occupation_type?: string | null;
          photo_path?: string | null;
          purpose_of_loan?: string | null;
          purpose_other?: string | null;
          spouse_name?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      document_templates: {
        Row: {
          body: string | null;
          code: string;
          created_at: string;
          created_by: string | null;
          file_path: string | null;
          id: string;
          name: string;
          status: Database["public"]["Enums"]["record_status"];
          updated_at: string;
          variables: Json;
        };
        Insert: {
          body?: string | null;
          code: string;
          created_at?: string;
          created_by?: string | null;
          file_path?: string | null;
          id?: string;
          name: string;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
          variables?: Json;
        };
        Update: {
          body?: string | null;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          file_path?: string | null;
          id?: string;
          name?: string;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
          variables?: Json;
        };
        Relationships: [];
      };
      gold_rates: {
        Row: {
          created_at: string;
          created_by: string | null;
          effective_from: string;
          effective_to: string | null;
          id: string;
          rate_per_gram: number;
          rate_per_gram_24k: number | null;
          status: Database["public"]["Enums"]["record_status"];
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          rate_per_gram: number;
          rate_per_gram_24k?: number | null;
          status?: Database["public"]["Enums"]["record_status"];
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          rate_per_gram?: number;
          rate_per_gram_24k?: number | null;
          status?: Database["public"]["Enums"]["record_status"];
        };
        Relationships: [];
      };
      item_master: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          sort_order: number;
          status: Database["public"]["Enums"]["record_status"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          sort_order?: number;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          sort_order?: number;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      loan_accounts: {
        Row: {
          closed_at: string | null;
          created_at: string;
          disbursed_amount: number;
          disbursement_date: string | null;
          emi_amount: number;
          id: string;
          loan_application_id: string;
          loan_id: string;
          maturity_date: string | null;
          status: Database["public"]["Enums"]["loan_status"];
          updated_at: string;
        };
        Insert: {
          closed_at?: string | null;
          created_at?: string;
          disbursed_amount?: number;
          disbursement_date?: string | null;
          emi_amount?: number;
          id?: string;
          loan_application_id: string;
          loan_id: string;
          maturity_date?: string | null;
          status?: Database["public"]["Enums"]["loan_status"];
          updated_at?: string;
        };
        Update: {
          closed_at?: string | null;
          created_at?: string;
          disbursed_amount?: number;
          disbursement_date?: string | null;
          emi_amount?: number;
          id?: string;
          loan_application_id?: string;
          loan_id?: string;
          maturity_date?: string | null;
          status?: Database["public"]["Enums"]["loan_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "loan_accounts_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: true;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_applications: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          branch_id: string | null;
          case_type: Database["public"]["Enums"]["loan_case_type"];
          created_at: string;
          customer_id: string;
          disbursal_mode: Database["public"]["Enums"]["disbursal_mode"];
          disbursed_at: string | null;
          gold_rate_per_gram: number;
          id: string;
          interest_frequency: Database["public"]["Enums"]["interest_frequency"];
          loan_amount: number;
          loan_date: string;
          loan_id: string;
          ltv_percent: number;
          maturity_date: string | null;
          net_disbursement: number;
          packet_number: string;
          previous_loan_closure_amount: number | null;
          previous_loan_id: string | null;
          remarks: string | null;
          roi: number;
          sales_person_id: string;
          status: Database["public"]["Enums"]["loan_status"];
          submitted_at: string | null;
          tenure_months: number;
          total_22c_weight: number;
          total_charges: number;
          total_gold_value: number;
          total_gross_weight: number;
          total_net_weight: number;
          total_stone_weight: number;
          updated_at: string;
        };
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          branch_id?: string | null;
          case_type?: Database["public"]["Enums"]["loan_case_type"];
          created_at?: string;
          customer_id: string;
          disbursal_mode?: Database["public"]["Enums"]["disbursal_mode"];
          disbursed_at?: string | null;
          gold_rate_per_gram?: number;
          id?: string;
          interest_frequency?: Database["public"]["Enums"]["interest_frequency"];
          loan_amount?: number;
          loan_date?: string;
          loan_id: string;
          ltv_percent?: number;
          maturity_date?: string | null;
          net_disbursement?: number;
          packet_number: string;
          previous_loan_closure_amount?: number | null;
          previous_loan_id?: string | null;
          remarks?: string | null;
          roi?: number;
          sales_person_id: string;
          status?: Database["public"]["Enums"]["loan_status"];
          submitted_at?: string | null;
          tenure_months?: number;
          total_22c_weight?: number;
          total_charges?: number;
          total_gold_value?: number;
          total_gross_weight?: number;
          total_net_weight?: number;
          total_stone_weight?: number;
          updated_at?: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          branch_id?: string | null;
          case_type?: Database["public"]["Enums"]["loan_case_type"];
          created_at?: string;
          customer_id?: string;
          disbursal_mode?: Database["public"]["Enums"]["disbursal_mode"];
          disbursed_at?: string | null;
          gold_rate_per_gram?: number;
          id?: string;
          interest_frequency?: Database["public"]["Enums"]["interest_frequency"];
          loan_amount?: number;
          loan_date?: string;
          loan_id?: string;
          ltv_percent?: number;
          maturity_date?: string | null;
          net_disbursement?: number;
          packet_number?: string;
          previous_loan_closure_amount?: number | null;
          previous_loan_id?: string | null;
          remarks?: string | null;
          roi?: number;
          sales_person_id?: string;
          status?: Database["public"]["Enums"]["loan_status"];
          submitted_at?: string | null;
          tenure_months?: number;
          total_22c_weight?: number;
          total_charges?: number;
          total_gold_value?: number;
          total_gross_weight?: number;
          total_net_weight?: number;
          total_stone_weight?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "loan_applications_branch_id_fkey";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branch_master";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loan_applications_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loan_applications_sales_person_id_fkey";
            columns: ["sales_person_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loan_applications_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_approvals: {
        Row: {
          created_at: string;
          decided_by: string | null;
          decision: string;
          id: string;
          loan_application_id: string;
          remarks: string | null;
          roi: number | null;
          sanctioned_amount: number | null;
          tenure_months: number | null;
        };
        Insert: {
          created_at?: string;
          decided_by?: string | null;
          decision: string;
          id?: string;
          loan_application_id: string;
          remarks?: string | null;
          roi?: number | null;
          sanctioned_amount?: number | null;
          tenure_months?: number | null;
        };
        Update: {
          created_at?: string;
          decided_by?: string | null;
          decision?: string;
          id?: string;
          loan_application_id?: string;
          remarks?: string | null;
          roi?: number | null;
          sanctioned_amount?: number | null;
          tenure_months?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "loan_approvals_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: false;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loan_approvals_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_asset_photos: {
        Row: {
          caption: string | null;
          created_at: string;
          file_path: string;
          id: string;
          loan_application_id: string;
          uploaded_by: string | null;
        };
        Insert: {
          caption?: string | null;
          created_at?: string;
          file_path: string;
          id?: string;
          loan_application_id: string;
          uploaded_by?: string | null;
        };
        Update: {
          caption?: string | null;
          created_at?: string;
          file_path?: string;
          id?: string;
          loan_application_id?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "loan_asset_photos_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: false;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_assets: {
        Row: {
          amount: number;
          carat: number;
          created_at: string;
          gross_weight: number;
          id: string;
          item_name: string;
          loan_application_id: string;
          net_weight: number;
          other_ornament_name: string | null;
          quantity: number;
          rate_per_gram: number;
          sr_no: number;
          stone_weight: number;
          weight_22c: number;
        };
        Insert: {
          amount?: number;
          carat: number;
          created_at?: string;
          gross_weight?: number;
          id?: string;
          item_name: string;
          loan_application_id: string;
          net_weight?: number;
          other_ornament_name?: string | null;
          quantity?: number;
          rate_per_gram?: number;
          sr_no?: number;
          stone_weight?: number;
          weight_22c?: number;
        };
        Update: {
          amount?: number;
          carat?: number;
          created_at?: string;
          gross_weight?: number;
          id?: string;
          item_name?: string;
          loan_application_id?: string;
          net_weight?: number;
          other_ornament_name?: string | null;
          quantity?: number;
          rate_per_gram?: number;
          sr_no?: number;
          stone_weight?: number;
          weight_22c?: number;
        };
        Relationships: [
          {
            foreignKeyName: "loan_assets_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: false;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_bank_details: {
        Row: {
          account_holder_name: string | null;
          account_number: string | null;
          bank_id: string | null;
          bank_name: string | null;
          branch_name: string | null;
          created_at: string;
          id: string;
          ifsc_code: string | null;
          loan_application_id: string;
          updated_at: string;
        };
        Insert: {
          account_holder_name?: string | null;
          account_number?: string | null;
          bank_id?: string | null;
          bank_name?: string | null;
          branch_name?: string | null;
          created_at?: string;
          id?: string;
          ifsc_code?: string | null;
          loan_application_id: string;
          updated_at?: string;
        };
        Update: {
          account_holder_name?: string | null;
          account_number?: string | null;
          bank_id?: string | null;
          bank_name?: string | null;
          branch_name?: string | null;
          created_at?: string;
          id?: string;
          ifsc_code?: string | null;
          loan_application_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "loan_bank_details_bank_id_fkey";
            columns: ["bank_id"];
            isOneToOne: false;
            referencedRelation: "bank_master";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loan_bank_details_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: true;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_charges: {
        Row: {
          amount: number;
          charge_master_id: string | null;
          charge_type: Database["public"]["Enums"]["charge_type"];
          created_at: string;
          deduct_at_disbursement: boolean;
          id: string;
          loan_application_id: string;
          name: string;
          value: number;
        };
        Insert: {
          amount?: number;
          charge_master_id?: string | null;
          charge_type: Database["public"]["Enums"]["charge_type"];
          created_at?: string;
          deduct_at_disbursement?: boolean;
          id?: string;
          loan_application_id: string;
          name: string;
          value?: number;
        };
        Update: {
          amount?: number;
          charge_master_id?: string | null;
          charge_type?: Database["public"]["Enums"]["charge_type"];
          created_at?: string;
          deduct_at_disbursement?: boolean;
          id?: string;
          loan_application_id?: string;
          name?: string;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "loan_charges_charge_master_id_fkey";
            columns: ["charge_master_id"];
            isOneToOne: false;
            referencedRelation: "charge_master";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loan_charges_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: false;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_documents: {
        Row: {
          created_at: string;
          doc_type: string;
          file_path: string;
          generated: boolean;
          id: string;
          loan_application_id: string;
          uploaded_by: string | null;
        };
        Insert: {
          created_at?: string;
          doc_type: string;
          file_path: string;
          generated?: boolean;
          id?: string;
          loan_application_id: string;
          uploaded_by?: string | null;
        };
        Update: {
          created_at?: string;
          doc_type?: string;
          file_path?: string;
          generated?: boolean;
          id?: string;
          loan_application_id?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "loan_documents_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: false;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_transaction_allocations: {
        Row: {
          created_at: string;
          fees: number;
          id: string;
          interest: number;
          penalty: number;
          principal: number;
          schedule_item_id: string | null;
          transaction_id: string;
        };
        Insert: {
          created_at?: string;
          fees?: number;
          id?: string;
          interest?: number;
          penalty?: number;
          principal?: number;
          schedule_item_id?: string | null;
          transaction_id: string;
        };
        Update: {
          created_at?: string;
          fees?: number;
          id?: string;
          interest?: number;
          penalty?: number;
          principal?: number;
          schedule_item_id?: string | null;
          transaction_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "loan_transaction_allocations_schedule_item_id_fkey";
            columns: ["schedule_item_id"];
            isOneToOne: false;
            referencedRelation: "repayment_schedule_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loan_transaction_allocations_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "loan_transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      loan_transactions: {
        Row: {
          amount: number;
          created_at: string;
          created_by: string;
          direction: number;
          id: string;
          loan_application_id: string;
          narration: string | null;
          payment_mode: Database["public"]["Enums"]["payment_mode"] | null;
          reference: string | null;
          reversed_by: string | null;
          txn_date: string;
          txn_type: Database["public"]["Enums"]["txn_type"];
        };
        Insert: {
          amount: number;
          created_at?: string;
          created_by: string;
          direction?: number;
          id?: string;
          loan_application_id: string;
          narration?: string | null;
          payment_mode?: Database["public"]["Enums"]["payment_mode"] | null;
          reference?: string | null;
          reversed_by?: string | null;
          txn_date?: string;
          txn_type: Database["public"]["Enums"]["txn_type"];
        };
        Update: {
          amount?: number;
          created_at?: string;
          created_by?: string;
          direction?: number;
          id?: string;
          loan_application_id?: string;
          narration?: string | null;
          payment_mode?: Database["public"]["Enums"]["payment_mode"] | null;
          reference?: string | null;
          reversed_by?: string | null;
          txn_date?: string;
          txn_type?: Database["public"]["Enums"]["txn_type"];
        };
        Relationships: [
          {
            foreignKeyName: "loan_transactions_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: false;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "loan_transactions_reversed_by_fkey";
            columns: ["reversed_by"];
            isOneToOne: false;
            referencedRelation: "loan_transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      password_reset_otps: {
        Row: {
          attempts: number;
          code_hash: string;
          consumed_at: string | null;
          created_at: string;
          delivered: boolean;
          expires_at: string;
          id: string;
          mobile: string;
          user_id: string;
          username: string;
        };
        Insert: {
          attempts?: number;
          code_hash: string;
          consumed_at?: string | null;
          created_at?: string;
          delivered?: boolean;
          expires_at: string;
          id?: string;
          mobile: string;
          user_id: string;
          username: string;
        };
        Update: {
          attempts?: number;
          code_hash?: string;
          consumed_at?: string | null;
          created_at?: string;
          delivered?: boolean;
          expires_at?: string;
          id?: string;
          mobile?: string;
          user_id?: string;
          username?: string;
        };
        Relationships: [];
      };
      permissions: {
        Row: {
          code: string;
          created_at: string;
          description: string | null;
          id: string;
          module: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          module: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          module?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          branch_id: string | null;
          created_at: string;
          created_by: string | null;
          email: string | null;
          first_name: string;
          id: string;
          last_name: string;
          mobile: string | null;
          status: Database["public"]["Enums"]["record_status"];
          updated_at: string;
          username: string;
        };
        Insert: {
          branch_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          first_name: string;
          id: string;
          last_name: string;
          mobile?: string | null;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
          username: string;
        };
        Update: {
          branch_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          first_name?: string;
          id?: string;
          last_name?: string;
          mobile?: string | null;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_branch_fk";
            columns: ["branch_id"];
            isOneToOne: false;
            referencedRelation: "branch_master";
            referencedColumns: ["id"];
          },
        ];
      };
      repayment_schedule_items: {
        Row: {
          closing_principal: number;
          created_at: string;
          due_date: string;
          fees: number;
          id: string;
          installment_no: number;
          interest: number;
          paid_amount: number;
          principal: number;
          schedule_id: string;
          status: Database["public"]["Enums"]["installment_status"];
          total_due: number;
        };
        Insert: {
          closing_principal?: number;
          created_at?: string;
          due_date: string;
          fees?: number;
          id?: string;
          installment_no: number;
          interest?: number;
          paid_amount?: number;
          principal?: number;
          schedule_id: string;
          status?: Database["public"]["Enums"]["installment_status"];
          total_due?: number;
        };
        Update: {
          closing_principal?: number;
          created_at?: string;
          due_date?: string;
          fees?: number;
          id?: string;
          installment_no?: number;
          interest?: number;
          paid_amount?: number;
          principal?: number;
          schedule_id?: string;
          status?: Database["public"]["Enums"]["installment_status"];
          total_due?: number;
        };
        Relationships: [
          {
            foreignKeyName: "repayment_schedule_items_schedule_id_fkey";
            columns: ["schedule_id"];
            isOneToOne: false;
            referencedRelation: "repayment_schedules";
            referencedColumns: ["id"];
          },
        ];
      };
      repayment_schedules: {
        Row: {
          created_at: string;
          generated_by: string | null;
          id: string;
          interval_days: number;
          is_current: boolean;
          loan_application_id: string;
          start_date: string;
          version: number;
        };
        Insert: {
          created_at?: string;
          generated_by?: string | null;
          id?: string;
          interval_days?: number;
          is_current?: boolean;
          loan_application_id: string;
          start_date: string;
          version?: number;
        };
        Update: {
          created_at?: string;
          generated_by?: string | null;
          id?: string;
          interval_days?: number;
          is_current?: boolean;
          loan_application_id?: string;
          start_date?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "repayment_schedules_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: false;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
        ];
      };
      role_permissions: {
        Row: {
          created_at: string;
          id: string;
          permission_code: string;
          role: Database["public"]["Enums"]["app_role"];
        };
        Insert: {
          created_at?: string;
          id?: string;
          permission_code: string;
          role: Database["public"]["Enums"]["app_role"];
        };
        Update: {
          created_at?: string;
          id?: string;
          permission_code?: string;
          role?: Database["public"]["Enums"]["app_role"];
        };
        Relationships: [
          {
            foreignKeyName: "role_permissions_permission_code_fkey";
            columns: ["permission_code"];
            isOneToOne: false;
            referencedRelation: "permissions";
            referencedColumns: ["code"];
          },
        ];
      };
      rpg_rates: {
        Row: {
          carat: number;
          created_at: string;
          created_by: string | null;
          effective_from: string;
          effective_to: string | null;
          id: string;
          rate_per_gram: number;
          status: Database["public"]["Enums"]["record_status"];
        };
        Insert: {
          carat?: number;
          created_at?: string;
          created_by?: string | null;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          rate_per_gram: number;
          status?: Database["public"]["Enums"]["record_status"];
        };
        Update: {
          carat?: number;
          created_at?: string;
          created_by?: string | null;
          effective_from?: string;
          effective_to?: string | null;
          id?: string;
          rate_per_gram?: number;
          status?: Database["public"]["Enums"]["record_status"];
        };
        Relationships: [];
      };
      roles: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          role: Database["public"]["Enums"]["app_role"];
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          role: Database["public"]["Enums"]["app_role"];
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          role?: Database["public"]["Enums"]["app_role"];
        };
        Relationships: [];
      };
      system_settings: {
        Row: {
          description: string | null;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: Json;
        };
        Insert: {
          description?: string | null;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: Json;
        };
        Update: {
          description?: string | null;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: Json;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          application_id: string | null;
          created_at: string;
          id: string;
          loan_id: string | null;
          message: string;
          read: boolean;
          title: string;
          type: string;
          user_id: string;
        };
        Insert: {
          application_id?: string | null;
          created_at?: string;
          id?: string;
          loan_id?: string | null;
          message: string;
          read?: boolean;
          title: string;
          type?: string;
          user_id: string;
        };
        Update: {
          application_id?: string | null;
          created_at?: string;
          id?: string;
          loan_id?: string | null;
          message?: string;
          read?: boolean;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      sms_logs: {
        Row: {
          created_at: string;
          id: string;
          loan_application_id: string | null;
          loan_id: string;
          message_text: string;
          provider: string;
          recipient_mobile: string;
          recipient_name: string;
          response_payload: Json | null;
          status: string;
          template_type: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          loan_application_id?: string | null;
          loan_id: string;
          message_text: string;
          provider: string;
          recipient_mobile: string;
          recipient_name: string;
          response_payload?: Json | null;
          status?: string;
          template_type: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          loan_application_id?: string | null;
          loan_id?: string;
          message_text?: string;
          provider?: string;
          recipient_mobile?: string;
          recipient_name?: string;
          response_payload?: Json | null;
          status?: string;
          template_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sms_logs_loan_application_id_fkey";
            columns: ["loan_application_id"];
            isOneToOne: false;
            referencedRelation: "loan_applications";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      can_edit_loan: { Args: { _loan: string }; Returns: boolean };
      can_view_loan: { Args: { _loan: string }; Returns: boolean };
      current_gold_rate: { Args: never; Returns: number };
      current_gold_rates: {
        Args: never;
        Returns: {
          effective_from: string;
          rate_22k: number;
          rate_24k: number;
        }[];
      };
      current_permissions: { Args: never; Returns: string[] };
      has_permission: {
        Args: { _code: string; _user_id: string };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_super_user: { Args: never; Returns: boolean };
      is_valid_username: { Args: { _u: string }; Returns: boolean };
      next_loan_id: { Args: never; Returns: string };
      next_packet_number: { Args: never; Returns: string };
    };
    Enums: {
      app_role: "gold_loan_sales_person" | "gold_loan_credit_manager" | "accountant" | "super_user";
      charge_type: "percentage" | "flat";
      disbursal_mode: "cash" | "neft" | "rtgs" | "imps";
      gender_type: "male" | "female" | "other";
      installment_status: "pending" | "partially_paid" | "paid" | "overdue" | "waived";
      interest_frequency: "monthly" | "quarterly" | "semi_annually" | "annually";
      kyc_status: "pending" | "verified" | "rejected";
      loan_case_type: "fresh" | "bt" | "bt_topup" | "topup";
      loan_status:
        | "draft"
        | "submitted"
        | "under_review"
        | "approved"
        | "rejected"
        | "pending_disbursal"
        | "disbursed"
        | "active"
        | "partially_paid"
        | "pending_foreclosure"
        | "foreclosed"
        | "closed"
        | "renewed"
        | "expired"
        | "cancelled";
      marital_status: "single" | "married";
      payment_mode: "cash" | "bank_transfer";
      record_status: "active" | "inactive";
      txn_type:
        | "disbursement"
        | "repayment"
        | "prepayment"
        | "fee"
        | "penalty"
        | "adjustment"
        | "foreclosure";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["gold_loan_sales_person", "gold_loan_credit_manager", "accountant", "super_user"],
      charge_type: ["percentage", "flat"],
      disbursal_mode: ["cash", "neft", "rtgs", "imps"],
      gender_type: ["male", "female", "other"],
      installment_status: ["pending", "partially_paid", "paid", "overdue", "waived"],
      interest_frequency: ["monthly", "quarterly", "semi_annually", "annually"],
      kyc_status: ["pending", "verified", "rejected"],
      loan_case_type: ["fresh", "bt", "bt_topup", "topup"],
      loan_status: [
        "draft",
        "submitted",
        "under_review",
        "approved",
        "rejected",
        "pending_disbursal",
        "disbursed",
        "active",
        "partially_paid",
        "pending_foreclosure",
        "foreclosed",
        "closed",
        "renewed",
        "expired",
        "cancelled",
      ],
      marital_status: ["single", "married"],
      payment_mode: ["cash", "bank_transfer"],
      record_status: ["active", "inactive"],
      txn_type: [
        "disbursement",
        "repayment",
        "prepayment",
        "fee",
        "penalty",
        "adjustment",
        "foreclosure",
      ],
    },
  },
} as const;
