# Fuji Gold Loan Management System — Database Entity Relationship & Schema Reference

**Project:** Fuji Global Finance  
**Date:** September 10, 2026

---

## Complete Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    PROFILES {
        uuid id PK
        string username UK
        string first_name
        string last_name
        string mobile
        string email
        uuid branch_id FK
        record_status status
    }

    ROLES {
        uuid id PK
        app_role role UK
        string name
        string description
    }

    PERMISSIONS {
        uuid id PK
        string code UK
        string module
        string description
    }

    USER_ROLES {
        uuid id PK
        uuid user_id FK
        app_role role
    }

    ROLE_PERMISSIONS {
        uuid id PK
        app_role role
        string permission_code FK
    }

    BRANCH_MASTER {
        uuid id PK
        string code UK
        string name
        string city
        string state
        record_status status
    }

    BANK_MASTER {
        uuid id PK
        string name UK
        string short_code
        record_status status
    }

    ITEM_MASTER {
        uuid id PK
        string name UK
        integer sort_order
        record_status status
    }

    CHARGE_MASTER {
        uuid id PK
        string name UK
        charge_type charge_type
        numeric value
        boolean deduct_at_disbursement
        record_status status
    }

    GOLD_RATES {
        uuid id PK
        numeric rate_per_gram
        numeric rate_per_gram_24k
        timestamptz effective_from
        timestamptz effective_to
        record_status status
    }

    RPG_RATES {
        uuid id PK
        numeric rate_per_gram
        timestamptz effective_from
        timestamptz effective_to
        record_status status
    }

    CUSTOMERS {
        uuid id PK
        string first_name
        string middle_name
        string last_name
        string father_name
        string mother_name
        string spouse_name
        date date_of_birth
        gender_type gender
        marital_status marital_status
        string mobile
        string photo_path
    }

    CUSTOMER_ADDRESSES {
        uuid id PK
        uuid customer_id FK
        string address_type
        string line1
        string city
        string district
        string state
        string pincode
    }

    CUSTOMER_KYC {
        uuid id PK
        uuid customer_id FK
        string document_type
        string document_number
        string document_name
        string file_path
        kyc_status verification_status
    }

    LOAN_APPLICATIONS {
        uuid id PK
        string loan_id UK
        string packet_number UK
        uuid customer_id FK
        uuid branch_id FK
        loan_case_type case_type
        loan_status status
        numeric loan_amount
        integer tenure_months
        numeric roi
        numeric total_gross_weight
        numeric total_stone_weight
        numeric total_net_weight
        numeric total_22c_weight
        numeric total_gold_value
        numeric total_charges
        numeric net_disbursement
        uuid sales_person_id FK
        uuid approved_by FK
    }

    LOAN_ASSETS {
        uuid id PK
        uuid loan_application_id FK
        integer sr_no
        string item_name
        string other_ornament_name
        integer carat
        integer quantity
        numeric gross_weight
        numeric stone_weight
        numeric net_weight
        numeric weight_22c
        numeric amount
        string status
    }

    LOAN_ASSET_PHOTOS {
        uuid id PK
        uuid loan_application_id FK
        string file_path
        string caption
    }

    LOAN_ASSET_RELEASES {
        uuid id PK
        uuid loan_application_id FK
        uuid asset_id FK
        uuid released_by FK
        timestamptz release_date
        string reason
    }

    LOAN_BANK_DETAILS {
        uuid id PK
        uuid loan_application_id FK
        uuid bank_id FK
        string bank_name
        string ifsc_code
        string account_number
        string account_holder_name
    }

    LOAN_CHARGES {
        uuid id PK
        uuid loan_application_id FK
        uuid charge_master_id FK
        string name
        charge_type charge_type
        numeric value
        numeric amount
    }

    LOAN_ACCOUNTS {
        uuid id PK
        uuid loan_application_id FK
        string loan_id UK
        numeric disbursed_amount
        date disbursement_date
        date maturity_date
        numeric emi_amount
        loan_status status
    }

    REPAYMENT_SCHEDULES {
        uuid id PK
        uuid loan_application_id FK
        integer version
        boolean is_current
        date start_date
        integer interval_days
    }

    REPAYMENT_SCHEDULE_ITEMS {
        uuid id PK
        uuid schedule_id FK
        integer installment_no
        date due_date
        numeric principal
        numeric interest
        numeric fees
        numeric total_due
        numeric closing_principal
        installment_status status
        numeric paid_amount
    }

    LOAN_TRANSACTIONS {
        uuid id PK
        uuid loan_application_id FK
        txn_type txn_type
        date txn_date
        numeric amount
        smallint direction
        payment_mode payment_mode
        string reference
        jsonb cash_denominations
        uuid created_by FK
    }

    LOAN_TRANSACTION_ALLOCATIONS {
        uuid id PK
        uuid transaction_id FK
        uuid schedule_item_id FK
        numeric principal
        numeric interest
        numeric fees
        numeric penalty
    }

    LOAN_RENEWALS {
        uuid id PK
        uuid old_loan_application_id FK
        uuid new_loan_application_id FK
        timestamptz renewal_date
        uuid renewed_by FK
        string reason
    }

    AUDIT_LOGS {
        uuid id PK
        uuid actor_id FK
        string action
        string entity
        string entity_id
        jsonb before_data
        jsonb after_data
    }

    PROFILES ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned
    ROLES ||--o{ ROLE_PERMISSIONS : maps
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : includes
    CUSTOMERS ||--o{ CUSTOMER_ADDRESSES : addresses
    CUSTOMERS ||--o{ CUSTOMER_KYC : kyc
    CUSTOMERS ||--o{ LOAN_APPLICATIONS : loans
    LOAN_APPLICATIONS ||--o{ LOAN_ASSETS : assets
    LOAN_ASSETS ||--o{ LOAN_ASSET_PHOTOS : photos
    LOAN_APPLICATIONS ||--o{ LOAN_CHARGES : charges
    LOAN_APPLICATIONS ||--o| LOAN_BANK_DETAILS : bank
    LOAN_APPLICATIONS ||--o| LOAN_ACCOUNTS : account
    LOAN_APPLICATIONS ||--o{ REPAYMENT_SCHEDULES : schedules
    REPAYMENT_SCHEDULES ||--o{ REPAYMENT_SCHEDULE_ITEMS : items
    LOAN_APPLICATIONS ||--o{ LOAN_TRANSACTIONS : transactions
    LOAN_TRANSACTIONS ||--o{ LOAN_TRANSACTION_ALLOCATIONS : allocations
    REPAYMENT_SCHEDULE_ITEMS ||--o{ LOAN_TRANSACTION_ALLOCATIONS : allocated_from
    LOAN_APPLICATIONS ||--o{ LOAN_ASSET_RELEASES : asset_releases
    LOAN_APPLICATIONS ||--o{ LOAN_RENEWALS : renewal_origin
```
