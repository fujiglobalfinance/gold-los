-- ============================================================================
-- FUJI GLOBAL FINANCE — GOLD LOAN MANAGEMENT SYSTEM
-- Fresh-Install Production Database Deployment Package
-- Target Engine: PostgreSQL 15+ / Supabase PostgreSQL
-- Version: Phase 12.3 Production Release
-- Idempotent, Additive, and Safe for Fresh Supabase Database Setup
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Consolidated Remote Deployment Package
-- Target Supabase Project Ref: xcrljbeaqsxailqefgsz
-- Includes All Migrations through Phase 12.3 (20260911000001)
-- SAFE / NON-DESTRUCTIVE: Preserves all existing data & schema
-- ============================================================================


-- ============================================================================
-- MIGRATION FILE: 20260905112755_709d55a8-bfa1-474c-a342-480f7ffa10e7.sql
-- ============================================================================

-- ============ ENUMS ============
create type public.app_role as enum ('gold_loan_sales_person','gold_loan_credit_manager','accountant','super_user');
create type public.record_status as enum ('active','inactive');
create type public.charge_type as enum ('percentage','flat');

-- ============ UTILITY ============
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;

create or replace function public.is_valid_username(_u text)
returns boolean language sql immutable set search_path = public as $$
  select _u ~ '^(?!\.)(?!.*\.\.)(?!.*\.$)[a-z0-9._]{5,30}$'
$$;

-- ============ PROFILES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  first_name text not null,
  last_name text not null,
  mobile text,
  email text,
  branch_id uuid,
  status public.record_status not null default 'active',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (public.is_valid_username(username))
);
create index profiles_username_idx on public.profiles (lower(username));
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

-- ============ ROLES & PERMISSIONS ============
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  role public.app_role not null unique,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);
grant select on public.roles to authenticated;
grant all on public.roles to service_role;
alter table public.roles enable row level security;

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  module text not null,
  description text,
  created_at timestamptz not null default now()
);
grant select on public.permissions to authenticated;
grant all on public.permissions to service_role;
alter table public.permissions enable row level security;

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role public.app_role not null,
  permission_code text not null references public.permissions(code) on delete cascade,
  created_at timestamptz not null default now(),
  unique (role, permission_code)
);
grant select on public.role_permissions to authenticated;
grant all on public.role_permissions to service_role;
alter table public.role_permissions enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
create index user_roles_user_idx on public.user_roles(user_id);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.has_permission(_user_id uuid, _code text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles ur
    join public.role_permissions rp on rp.role = ur.role
    where ur.user_id = _user_id and rp.permission_code = _code
  )
$$;

create or replace function public.is_super_user()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'super_user')
$$;

create or replace function public.current_permissions()
returns setof text language sql stable security definer set search_path = public as $$
  select distinct rp.permission_code
  from public.user_roles ur
  join public.role_permissions rp on rp.role = ur.role
  where ur.user_id = auth.uid()
$$;

-- profile / role policies
create policy "own or super user read profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_super_user());
create policy "super user insert profiles" on public.profiles for insert to authenticated
  with check (public.is_super_user());
create policy "own or super user update profiles" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_super_user()) with check (id = auth.uid() or public.is_super_user());

create policy "read roles" on public.roles for select to authenticated using (true);
create policy "read permissions" on public.permissions for select to authenticated using (true);
create policy "read role permissions" on public.role_permissions for select to authenticated using (true);
create policy "read own roles or super user" on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.is_super_user());

-- ============ MASTERS ============
create table public.branch_master (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  city text,
  state text,
  status public.record_status not null default 'active',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger branch_master_updated_at before update on public.branch_master for each row execute function public.set_updated_at();
grant select, insert, update, delete on public.branch_master to authenticated;
grant all on public.branch_master to service_role;
alter table public.branch_master enable row level security;

alter table public.profiles add constraint profiles_branch_fk foreign key (branch_id) references public.branch_master(id);

create table public.bank_master (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  short_code text,
  status public.record_status not null default 'active',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger bank_master_updated_at before update on public.bank_master for each row execute function public.set_updated_at();
grant select, insert, update, delete on public.bank_master to authenticated;
grant all on public.bank_master to service_role;
alter table public.bank_master enable row level security;

create table public.item_master (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  sort_order integer not null default 0,
  status public.record_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger item_master_updated_at before update on public.item_master for each row execute function public.set_updated_at();
grant select, insert, update, delete on public.item_master to authenticated;
grant all on public.item_master to service_role;
alter table public.item_master enable row level security;

create table public.charge_master (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  charge_type public.charge_type not null default 'percentage',
  value numeric(12,4) not null default 0 check (value >= 0),
  deduct_at_disbursement boolean not null default true,
  status public.record_status not null default 'active',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger charge_master_updated_at before update on public.charge_master for each row execute function public.set_updated_at();
grant select, insert, update, delete on public.charge_master to authenticated;
grant all on public.charge_master to service_role;
alter table public.charge_master enable row level security;

create table public.gold_rates (
  id uuid primary key default gen_random_uuid(),
  rate_per_gram numeric(12,2) not null check (rate_per_gram > 0),
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  status public.record_status not null default 'active',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index gold_rates_active_idx on public.gold_rates (status, effective_from desc);
grant select, insert, update on public.gold_rates to authenticated;
grant all on public.gold_rates to service_role;
alter table public.gold_rates enable row level security;

create or replace function public.current_gold_rate()
returns numeric language sql stable security definer set search_path = public as $$
  select rate_per_gram from public.gold_rates
  where status = 'active' and effective_from <= now() and (effective_to is null or effective_to > now())
  order by effective_from desc limit 1
$$;

create table public.system_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.system_settings to authenticated;
grant all on public.system_settings to service_role;
alter table public.system_settings enable row level security;

-- master policies: read for all staff, write for super users
create policy "staff read branches" on public.branch_master for select to authenticated using (true);
create policy "super user write branches" on public.branch_master for all to authenticated using (public.is_super_user()) with check (public.is_super_user());
create policy "staff read banks" on public.bank_master for select to authenticated using (true);
create policy "super user write banks" on public.bank_master for all to authenticated using (public.is_super_user()) with check (public.is_super_user());
create policy "staff read items" on public.item_master for select to authenticated using (true);
create policy "super user write items" on public.item_master for all to authenticated using (public.is_super_user()) with check (public.is_super_user());
create policy "staff read charges" on public.charge_master for select to authenticated using (true);
create policy "super user write charges" on public.charge_master for all to authenticated using (public.is_super_user()) with check (public.is_super_user());
create policy "staff read gold rates" on public.gold_rates for select to authenticated using (true);
create policy "super user write gold rates" on public.gold_rates for all to authenticated using (public.is_super_user()) with check (public.is_super_user());
create policy "staff read settings" on public.system_settings for select to authenticated using (true);
create policy "super user write settings" on public.system_settings for all to authenticated using (public.is_super_user()) with check (public.is_super_user());

-- ============ NUMBER GENERATORS ============
create sequence public.loan_number_seq start with 100101 increment by 1;
create sequence public.packet_number_seq start with 1 increment by 1;

create or replace function public.next_loan_id()
returns text language plpgsql security definer set search_path = public as $$
declare v_prefix text; v_next bigint;
begin
  select coalesce(value #>> '{}', 'FG0GL') into v_prefix from public.system_settings where key = 'loan_id_prefix';
  v_next := nextval('public.loan_number_seq');
  return coalesce(v_prefix, 'FG0GL') || v_next::text;
end; $$;

create or replace function public.next_packet_number()
returns text language plpgsql security definer set search_path = public as $$
declare v_prefix text; v_next bigint;
begin
  select coalesce(value #>> '{}', 'PKT') into v_prefix from public.system_settings where key = 'packet_prefix';
  v_next := nextval('public.packet_number_seq');
  return coalesce(v_prefix, 'PKT') || lpad(v_next::text, 6, '0');
end; $$;

-- ============ SEED CONFIGURATION (masters only, no customer/loan data) ============
insert into public.roles (role, name, description) values
  ('gold_loan_sales_person','Gold Loan Sales Person','Creates and submits gold loan applications'),
  ('gold_loan_credit_manager','Gold Loan Credit Manager','Reviews, approves and sanctions loans'),
  ('accountant','Accountant','Handles disbursement, repayment and accounting entries'),
  ('super_user','Super User','Full system administration');

insert into public.permissions (code, module, description) values
  ('loan.view','Loans','View loan applications and accounts'),
  ('loan.view_all','Loans','View loans created by all users'),
  ('loan.create','Loans','Create new loan applications'),
  ('loan.edit','Loans','Edit loan applications'),
  ('loan.approve','Loans','Approve or reject loan applications'),
  ('loan.disburse','Loans','Disburse approved loans'),
  ('loan.rpg_override','Loans','Override rate per gram on gold assets'),
  ('repayment.create','Servicing','Record repayments, prepayments and foreclosure'),
  ('dashboard.view','Dashboard','View portfolio dashboard'),
  ('superuser.access','Super User','Access the Super User section'),
  ('master.manage','Super User','Manage masters and configuration'),
  ('user.manage','Super User','Create and manage users and roles'),
  ('audit.view','Super User','View audit logs');

insert into public.role_permissions (role, permission_code)
select 'gold_loan_sales_person'::public.app_role, c from unnest(array['loan.view','loan.create','loan.edit','dashboard.view']) c
union all
select 'gold_loan_credit_manager'::public.app_role, c from unnest(array['loan.view','loan.view_all','loan.create','loan.edit','loan.approve','loan.rpg_override','dashboard.view']) c
union all
select 'accountant'::public.app_role, c from unnest(array['loan.view','loan.view_all','loan.disburse','repayment.create','dashboard.view']) c
union all
select 'super_user'::public.app_role, code from public.permissions;

insert into public.system_settings (key, value, description) values
  ('loan_id_prefix', '"FG0GL"'::jsonb, 'Prefix used for generated loan account numbers'),
  ('packet_prefix', '"PKT"'::jsonb, 'Prefix used for generated packet numbers'),
  ('default_tenure_months', '12'::jsonb, 'Default gold loan tenure in months'),
  ('default_roi', '18'::jsonb, 'Default rate of interest (annual %)'),
  ('max_ltv_percent', '75'::jsonb, 'Maximum permitted loan to value ratio'),
  ('installment_interval_days', '30'::jsonb, 'Fixed number of days between installments'),
  ('app_version', '"1.0.0"'::jsonb, 'Application version shown on the login screen');

insert into public.item_master (name, sort_order) values
  ('Necklace',1),('Chain',2),('Mangal Sutra',3),('Ring',4),('Studs',5),('Bangles',6),('Bracelet',7),
  ('Kada',8),('Locket',9),('Chain with Locket',10),('Ear Ring',11),('Ear Chain',12),('Bali',13),
  ('Nath',14),('Tikka',15),('Rakhadi',16),('Ponchi / Punchi',17),('Aad',18),('Kanthi',19),
  ('Bajubandh',20),('Mandliya',21),('Ramnami',22),('Moti Item',23),('Broken Ornament',24),('Other Ornament',25);

insert into public.charge_master (name, charge_type, value, deduct_at_disbursement) values
  ('Processing Fee','percentage',0.5,true),
  ('Documentation Charges','flat',250,true);

insert into public.bank_master (name, short_code) values
  ('State Bank of India','SBIN'),('HDFC Bank','HDFC'),('ICICI Bank','ICIC'),('Axis Bank','UTIB'),
  ('Punjab National Bank','PUNB'),('Bank of Baroda','BARB'),('Kotak Mahindra Bank','KKBK'),
  ('Canara Bank','CNRB'),('Union Bank of India','UBIN'),('IDFC FIRST Bank','IDFB'),
  ('Bank of India','BKID'),('IndusInd Bank','INDB'),('Yes Bank','YESB'),('Central Bank of India','CBIN'),
  ('Indian Bank','IDIB'),('UCO Bank','UCBA'),('Bandhan Bank','BDBL'),('Federal Bank','FDRL');

insert into public.branch_master (code, name, city, state) values ('FG001','Head Office','Jaipur','Rajasthan');


-- ============================================================================
-- MIGRATION FILE: 20260905112825_d068be36-dede-434a-9962-bc89213194a4.sql
-- ============================================================================

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.next_loan_id() from public, anon, authenticated;
revoke all on function public.next_packet_number() from public, anon, authenticated;
revoke all on function public.has_role(uuid, public.app_role) from public, anon;
revoke all on function public.has_permission(uuid, text) from public, anon;
revoke all on function public.is_super_user() from public, anon;
revoke all on function public.current_permissions() from public, anon;
revoke all on function public.current_gold_rate() from public, anon;
revoke all on function public.is_valid_username(text) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated;
grant execute on function public.has_permission(uuid, text) to authenticated;
grant execute on function public.is_super_user() to authenticated;
grant execute on function public.current_permissions() to authenticated;
grant execute on function public.current_gold_rate() to authenticated;
grant execute on function public.is_valid_username(text) to authenticated;
grant execute on function public.next_loan_id() to service_role;
grant execute on function public.next_packet_number() to service_role;
grant execute on function public.set_updated_at() to service_role;


-- ============================================================================
-- MIGRATION FILE: 20260905112959_ce0e2cc9-1a1e-4924-839d-00130593cd7e.sql
-- ============================================================================

create type public.gender_type as enum ('male','female','other');
create type public.marital_status as enum ('single','married');
create type public.loan_case_type as enum ('fresh','bt','bt_topup','topup');
create type public.loan_status as enum ('draft','submitted','under_review','approved','rejected','disbursed','active','closed','foreclosed');
create type public.interest_frequency as enum ('monthly','quarterly','semi_annually','annually');
create type public.disbursal_mode as enum ('cash','neft','rtgs','imps');
create type public.payment_mode as enum ('cash','bank_transfer');
create type public.txn_type as enum ('disbursement','repayment','prepayment','fee','penalty','adjustment','foreclosure');
create type public.installment_status as enum ('pending','partially_paid','paid','overdue','waived');
create type public.kyc_status as enum ('pending','verified','rejected');

-- ============ CUSTOMERS ============
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  middle_name text,
  last_name text,
  father_name text,
  mother_name text,
  spouse_name text,
  date_of_birth date,
  gender public.gender_type,
  marital_status public.marital_status,
  education text,
  occupation_type text,
  purpose_of_loan text,
  purpose_other text,
  mobile text not null,
  photo_path text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customers_mobile_idx on public.customers(mobile);
create trigger customers_updated_at before update on public.customers for each row execute function public.set_updated_at();
grant select, insert, update on public.customers to authenticated;
grant all on public.customers to service_role;
alter table public.customers enable row level security;

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  address_type text not null default 'current',
  line1 text,
  line2 text,
  landmark text,
  city text,
  district text,
  state text,
  pincode text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customer_addresses_customer_idx on public.customer_addresses(customer_id);
create trigger customer_addresses_updated_at before update on public.customer_addresses for each row execute function public.set_updated_at();
grant select, insert, update, delete on public.customer_addresses to authenticated;
grant all on public.customer_addresses to service_role;
alter table public.customer_addresses enable row level security;

create table public.customer_kyc (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  document_type text not null,
  document_number text,
  document_name text,
  file_path text,
  verification_status public.kyc_status not null default 'pending',
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  extra jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customer_kyc_customer_idx on public.customer_kyc(customer_id);
create trigger customer_kyc_updated_at before update on public.customer_kyc for each row execute function public.set_updated_at();
grant select, insert, update, delete on public.customer_kyc to authenticated;
grant all on public.customer_kyc to service_role;
alter table public.customer_kyc enable row level security;

-- ============ LOAN APPLICATIONS ============
create table public.loan_applications (
  id uuid primary key default gen_random_uuid(),
  loan_id text not null unique,
  packet_number text not null unique,
  customer_id uuid not null references public.customers(id),
  branch_id uuid references public.branch_master(id),
  case_type public.loan_case_type not null default 'fresh',
  status public.loan_status not null default 'draft',
  loan_amount numeric(14,2) not null default 0 check (loan_amount >= 0),
  tenure_months integer not null default 12 check (tenure_months > 0),
  roi numeric(6,3) not null default 0 check (roi >= 0),
  interest_frequency public.interest_frequency not null default 'monthly',
  disbursal_mode public.disbursal_mode not null default 'neft',
  total_gross_weight numeric(12,3) not null default 0,
  total_stone_weight numeric(12,3) not null default 0,
  total_net_weight numeric(12,3) not null default 0,
  total_22c_weight numeric(12,3) not null default 0,
  total_gold_value numeric(14,2) not null default 0,
  ltv_percent numeric(6,2) not null default 0,
  total_charges numeric(14,2) not null default 0,
  net_disbursement numeric(14,2) not null default 0,
  gold_rate_per_gram numeric(12,2) not null default 0,
  sales_person_id uuid not null references auth.users(id),
  submitted_at timestamptz,
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  disbursed_at timestamptz,
  maturity_date date,
  remarks text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index loan_applications_status_idx on public.loan_applications(status);
create index loan_applications_sales_idx on public.loan_applications(sales_person_id);
create index loan_applications_customer_idx on public.loan_applications(customer_id);
create trigger loan_applications_updated_at before update on public.loan_applications for each row execute function public.set_updated_at();
grant select, insert, update on public.loan_applications to authenticated;
grant all on public.loan_applications to service_role;
alter table public.loan_applications enable row level security;

create table public.loan_assets (
  id uuid primary key default gen_random_uuid(),
  loan_application_id uuid not null references public.loan_applications(id) on delete cascade,
  sr_no integer not null default 1,
  item_name text not null,
  other_ornament_name text,
  carat integer not null check (carat between 1 and 24),
  quantity integer not null default 1 check (quantity > 0),
  rate_per_gram numeric(12,2) not null default 0,
  gross_weight numeric(12,3) not null default 0 check (gross_weight >= 0),
  stone_weight numeric(12,3) not null default 0 check (stone_weight >= 0),
  net_weight numeric(12,3) not null default 0,
  weight_22c numeric(12,3) not null default 0,
  amount numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);
create index loan_assets_loan_idx on public.loan_assets(loan_application_id);
grant select, insert, update, delete on public.loan_assets to authenticated;
grant all on public.loan_assets to service_role;
alter table public.loan_assets enable row level security;

create table public.loan_asset_photos (
  id uuid primary key default gen_random_uuid(),
  loan_application_id uuid not null references public.loan_applications(id) on delete cascade,
  file_path text not null,
  caption text,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index loan_asset_photos_loan_idx on public.loan_asset_photos(loan_application_id);
grant select, insert, update, delete on public.loan_asset_photos to authenticated;
grant all on public.loan_asset_photos to service_role;
alter table public.loan_asset_photos enable row level security;

create table public.loan_bank_details (
  id uuid primary key default gen_random_uuid(),
  loan_application_id uuid not null unique references public.loan_applications(id) on delete cascade,
  bank_id uuid references public.bank_master(id),
  bank_name text,
  ifsc_code text,
  branch_name text,
  account_number text,
  account_holder_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger loan_bank_details_updated_at before update on public.loan_bank_details for each row execute function public.set_updated_at();
grant select, insert, update, delete on public.loan_bank_details to authenticated;
grant all on public.loan_bank_details to service_role;
alter table public.loan_bank_details enable row level security;

create table public.loan_charges (
  id uuid primary key default gen_random_uuid(),
  loan_application_id uuid not null references public.loan_applications(id) on delete cascade,
  charge_master_id uuid references public.charge_master(id),
  name text not null,
  charge_type public.charge_type not null,
  value numeric(12,4) not null default 0,
  amount numeric(14,2) not null default 0,
  deduct_at_disbursement boolean not null default true,
  created_at timestamptz not null default now()
);
create index loan_charges_loan_idx on public.loan_charges(loan_application_id);
grant select, insert, update, delete on public.loan_charges to authenticated;
grant all on public.loan_charges to service_role;
alter table public.loan_charges enable row level security;

create table public.loan_accounts (
  id uuid primary key default gen_random_uuid(),
  loan_application_id uuid not null unique references public.loan_applications(id),
  loan_id text not null unique,
  disbursed_amount numeric(14,2) not null default 0,
  disbursement_date date,
  maturity_date date,
  emi_amount numeric(14,2) not null default 0,
  status public.loan_status not null default 'active',
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger loan_accounts_updated_at before update on public.loan_accounts for each row execute function public.set_updated_at();
grant select, insert, update on public.loan_accounts to authenticated;
grant all on public.loan_accounts to service_role;
alter table public.loan_accounts enable row level security;

create table public.repayment_schedules (
  id uuid primary key default gen_random_uuid(),
  loan_application_id uuid not null references public.loan_applications(id) on delete cascade,
  version integer not null default 1,
  is_current boolean not null default true,
  start_date date not null,
  interval_days integer not null default 30,
  generated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique (loan_application_id, version)
);
grant select, insert, update on public.repayment_schedules to authenticated;
grant all on public.repayment_schedules to service_role;
alter table public.repayment_schedules enable row level security;

create table public.repayment_schedule_items (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.repayment_schedules(id) on delete cascade,
  installment_no integer not null,
  due_date date not null,
  principal numeric(14,2) not null default 0,
  interest numeric(14,2) not null default 0,
  fees numeric(14,2) not null default 0,
  total_due numeric(14,2) not null default 0,
  closing_principal numeric(14,2) not null default 0,
  status public.installment_status not null default 'pending',
  paid_amount numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (schedule_id, installment_no)
);
create index rsi_schedule_idx on public.repayment_schedule_items(schedule_id);
grant select, insert, update on public.repayment_schedule_items to authenticated;
grant all on public.repayment_schedule_items to service_role;
alter table public.repayment_schedule_items enable row level security;

create table public.loan_transactions (
  id uuid primary key default gen_random_uuid(),
  loan_application_id uuid not null references public.loan_applications(id),
  txn_type public.txn_type not null,
  txn_date date not null default current_date,
  amount numeric(14,2) not null check (amount >= 0),
  direction smallint not null default 1 check (direction in (-1,1)),
  payment_mode public.payment_mode,
  reference text,
  narration text,
  created_by uuid not null references auth.users(id),
  reversed_by uuid references public.loan_transactions(id),
  created_at timestamptz not null default now()
);
create index loan_txn_loan_idx on public.loan_transactions(loan_application_id, txn_date);
grant select, insert on public.loan_transactions to authenticated;
grant all on public.loan_transactions to service_role;
alter table public.loan_transactions enable row level security;

create table public.loan_transaction_allocations (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.loan_transactions(id) on delete cascade,
  schedule_item_id uuid references public.repayment_schedule_items(id),
  principal numeric(14,2) not null default 0,
  interest numeric(14,2) not null default 0,
  fees numeric(14,2) not null default 0,
  penalty numeric(14,2) not null default 0,
  created_at timestamptz not null default now()
);
create index lta_txn_idx on public.loan_transaction_allocations(transaction_id);
grant select, insert on public.loan_transaction_allocations to authenticated;
grant all on public.loan_transaction_allocations to service_role;
alter table public.loan_transaction_allocations enable row level security;

create table public.loan_documents (
  id uuid primary key default gen_random_uuid(),
  loan_application_id uuid not null references public.loan_applications(id) on delete cascade,
  doc_type text not null,
  file_path text not null,
  generated boolean not null default false,
  uploaded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index loan_documents_loan_idx on public.loan_documents(loan_application_id);
grant select, insert, update, delete on public.loan_documents to authenticated;
grant all on public.loan_documents to service_role;
alter table public.loan_documents enable row level security;

create table public.document_templates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  body text,
  file_path text,
  variables jsonb not null default '[]'::jsonb,
  status public.record_status not null default 'active',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger document_templates_updated_at before update on public.document_templates for each row execute function public.set_updated_at();
grant select, insert, update, delete on public.document_templates to authenticated;
grant all on public.document_templates to service_role;
alter table public.document_templates enable row level security;

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  entity text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs(entity, entity_id);
create index audit_logs_created_idx on public.audit_logs(created_at desc);
grant select, insert on public.audit_logs to authenticated;
grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;

-- ============ HELPERS ============
create or replace function public.can_view_loan(_loan uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.loan_applications la
    where la.id = _loan
      and (public.has_permission(auth.uid(), 'loan.view_all') or la.sales_person_id = auth.uid())
  )
$$;
revoke all on function public.can_view_loan(uuid) from public, anon;
grant execute on function public.can_view_loan(uuid) to authenticated;

create or replace function public.can_edit_loan(_loan uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.loan_applications la
    where la.id = _loan
      and public.has_permission(auth.uid(), 'loan.edit')
      and (public.has_permission(auth.uid(), 'loan.view_all')
           or (la.sales_person_id = auth.uid() and la.status in ('draft','submitted')))
  )
$$;
revoke all on function public.can_edit_loan(uuid) from public, anon;
grant execute on function public.can_edit_loan(uuid) to authenticated;

-- ============ POLICIES ============
create policy "staff read customers" on public.customers for select to authenticated using (public.has_permission(auth.uid(),'loan.view'));
create policy "staff create customers" on public.customers for insert to authenticated with check (public.has_permission(auth.uid(),'loan.create'));
create policy "staff update customers" on public.customers for update to authenticated
  using (public.has_permission(auth.uid(),'loan.edit')) with check (public.has_permission(auth.uid(),'loan.edit'));

create policy "staff read addresses" on public.customer_addresses for select to authenticated using (public.has_permission(auth.uid(),'loan.view'));
create policy "staff write addresses" on public.customer_addresses for all to authenticated
  using (public.has_permission(auth.uid(),'loan.edit')) with check (public.has_permission(auth.uid(),'loan.edit'));

create policy "staff read kyc" on public.customer_kyc for select to authenticated using (public.has_permission(auth.uid(),'loan.view'));
create policy "staff write kyc" on public.customer_kyc for all to authenticated
  using (public.has_permission(auth.uid(),'loan.edit')) with check (public.has_permission(auth.uid(),'loan.edit'));

create policy "read own or all loans" on public.loan_applications for select to authenticated
  using (public.has_permission(auth.uid(),'loan.view_all') or sales_person_id = auth.uid());
create policy "create loans" on public.loan_applications for insert to authenticated
  with check (public.has_permission(auth.uid(),'loan.create') and sales_person_id = auth.uid());
create policy "update permitted loans" on public.loan_applications for update to authenticated
  using (public.can_edit_loan(id) or public.has_permission(auth.uid(),'loan.approve') or public.has_permission(auth.uid(),'loan.disburse'))
  with check (public.can_edit_loan(id) or public.has_permission(auth.uid(),'loan.approve') or public.has_permission(auth.uid(),'loan.disburse'));

create policy "read loan assets" on public.loan_assets for select to authenticated using (public.can_view_loan(loan_application_id));
create policy "write loan assets" on public.loan_assets for all to authenticated
  using (public.can_edit_loan(loan_application_id)) with check (public.can_edit_loan(loan_application_id));

create policy "read asset photos" on public.loan_asset_photos for select to authenticated using (public.can_view_loan(loan_application_id));
create policy "write asset photos" on public.loan_asset_photos for all to authenticated
  using (public.can_edit_loan(loan_application_id)) with check (public.can_edit_loan(loan_application_id));

create policy "read loan bank details" on public.loan_bank_details for select to authenticated using (public.can_view_loan(loan_application_id));
create policy "write loan bank details" on public.loan_bank_details for all to authenticated
  using (public.can_edit_loan(loan_application_id)) with check (public.can_edit_loan(loan_application_id));

create policy "read loan charges" on public.loan_charges for select to authenticated using (public.can_view_loan(loan_application_id));
create policy "write loan charges" on public.loan_charges for all to authenticated
  using (public.can_edit_loan(loan_application_id)) with check (public.can_edit_loan(loan_application_id));

create policy "read loan accounts" on public.loan_accounts for select to authenticated using (public.can_view_loan(loan_application_id));
create policy "write loan accounts" on public.loan_accounts for all to authenticated
  using (public.has_permission(auth.uid(),'loan.disburse')) with check (public.has_permission(auth.uid(),'loan.disburse'));

create policy "read schedules" on public.repayment_schedules for select to authenticated using (public.can_view_loan(loan_application_id));
create policy "write schedules" on public.repayment_schedules for all to authenticated
  using (public.can_edit_loan(loan_application_id) or public.has_permission(auth.uid(),'loan.disburse'))
  with check (public.can_edit_loan(loan_application_id) or public.has_permission(auth.uid(),'loan.disburse'));

create policy "read schedule items" on public.repayment_schedule_items for select to authenticated
  using (exists (select 1 from public.repayment_schedules s where s.id = schedule_id and public.can_view_loan(s.loan_application_id)));
create policy "write schedule items" on public.repayment_schedule_items for all to authenticated
  using (exists (select 1 from public.repayment_schedules s where s.id = schedule_id and (public.can_edit_loan(s.loan_application_id) or public.has_permission(auth.uid(),'repayment.create'))))
  with check (exists (select 1 from public.repayment_schedules s where s.id = schedule_id and (public.can_edit_loan(s.loan_application_id) or public.has_permission(auth.uid(),'repayment.create'))));

create policy "read loan transactions" on public.loan_transactions for select to authenticated using (public.can_view_loan(loan_application_id));
create policy "create loan transactions" on public.loan_transactions for insert to authenticated
  with check (created_by = auth.uid() and (public.has_permission(auth.uid(),'repayment.create') or public.has_permission(auth.uid(),'loan.disburse')));

create policy "read allocations" on public.loan_transaction_allocations for select to authenticated
  using (exists (select 1 from public.loan_transactions t where t.id = transaction_id and public.can_view_loan(t.loan_application_id)));
create policy "create allocations" on public.loan_transaction_allocations for insert to authenticated
  with check (exists (select 1 from public.loan_transactions t where t.id = transaction_id and t.created_by = auth.uid()));

create policy "read loan documents" on public.loan_documents for select to authenticated using (public.can_view_loan(loan_application_id));
create policy "write loan documents" on public.loan_documents for all to authenticated
  using (public.can_edit_loan(loan_application_id)) with check (public.can_edit_loan(loan_application_id));

create policy "staff read templates" on public.document_templates for select to authenticated using (true);
create policy "super user write templates" on public.document_templates for all to authenticated
  using (public.is_super_user()) with check (public.is_super_user());

create policy "audit read" on public.audit_logs for select to authenticated using (public.has_permission(auth.uid(),'audit.view'));
create policy "audit insert" on public.audit_logs for insert to authenticated with check (actor_id = auth.uid());

insert into public.document_templates (code, name, variables) values
  ('sanction_letter','Sanction Letter', '["date","customer_name","mobile","address","loan_id","loan_amount","roi","tenure_days","ornament_photo","asset_details","customer_photo","terms_and_conditions","customer_signature"]'::jsonb),
  ('repayment_schedule','Repayment Schedule', '["loan_id","customer_name","installments"]'::jsonb),
  ('terms_conditions','Terms & Conditions', '[]'::jsonb);


-- ============================================================================
-- MIGRATION FILE: 20260905113042_b3cf9e74-d4b0-475f-bac2-f8e4d1634c38.sql
-- ============================================================================

create policy "staff read loan files" on storage.objects for select to authenticated
  using (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.view'));
create policy "staff upload loan files" on storage.objects for insert to authenticated
  with check (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.create'));
create policy "staff update loan files" on storage.objects for update to authenticated
  using (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.edit'))
  with check (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.edit'));
create policy "staff delete loan files" on storage.objects for delete to authenticated
  using (bucket_id in ('loan-assets','customer-photos','kyc-documents') and public.has_permission(auth.uid(),'loan.edit'));


-- ============================================================================
-- MIGRATION FILE: 20260905113218_eba7cb51-282d-4c2c-901c-c695aaded134.sql
-- ============================================================================

create table public.password_reset_otps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null,
  mobile text not null,
  code_hash text not null,
  attempts smallint not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  delivered boolean not null default false,
  created_at timestamptz not null default now()
);
create index password_reset_otps_user_idx on public.password_reset_otps(user_id, created_at desc);
grant all on public.password_reset_otps to service_role;
alter table public.password_reset_otps enable row level security;
-- no policies: only trusted server code (service role) may read or write reset codes


-- ============================================================================
-- MIGRATION FILE: 20260908085047_f5c67c76-4fc8-4256-ab90-ca2f940e6558.sql
-- ============================================================================

ALTER TABLE public.gold_rates ADD COLUMN IF NOT EXISTS rate_per_gram_24k numeric;

CREATE OR REPLACE FUNCTION public.current_gold_rates()
RETURNS TABLE (rate_22k numeric, rate_24k numeric, effective_from timestamptz)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  select gr.rate_per_gram, gr.rate_per_gram_24k, gr.effective_from
  from public.gold_rates gr
  where gr.status = 'active'
    and gr.effective_from <= now()
    and (gr.effective_to is null or gr.effective_to > now())
  order by gr.effective_from desc
  limit 1
$$;

REVOKE ALL ON FUNCTION public.current_gold_rates() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_gold_rates() TO authenticated, service_role;

INSERT INTO public.system_settings (key, value, description) VALUES
  ('processing_fee_percent', '0.5'::jsonb, 'Processing fee as a percentage of loan amount'),
  ('renewal_fee_percent', '0.25'::jsonb, 'Renewal fee as a percentage of loan amount'),
  ('gst_percent', '18'::jsonb, 'GST percentage applied on fees'),
  ('default_branch_name', '"Bhilwara Head Office"'::jsonb, 'Default branch preselected on new loans')
ON CONFLICT (key) DO NOTHING;


-- ============================================================================
-- MIGRATION FILE: 20260908092245_14826172-37bf-41c8-bd6d-4a592ef4ac2f.sql
-- ============================================================================

-- 1. password_reset_otps: RLS is on with no policies by design. Make that explicit.
CREATE POLICY "No direct client access to reset codes"
  ON public.password_reset_otps
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

-- 2. Internal SECURITY DEFINER helpers should not be directly callable by clients.
REVOKE EXECUTE ON FUNCTION public.can_edit_loan(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.can_view_loan(uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_super_user() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_valid_username(text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.next_loan_id() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.next_packet_number() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.current_gold_rate() FROM anon;

-- 3. Keep what the application calls directly.
GRANT EXECUTE ON FUNCTION public.has_permission(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_permissions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_gold_rates() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_gold_rate() TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_edit_loan(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.can_view_loan(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.next_loan_id() TO service_role;
GRANT EXECUTE ON FUNCTION public.next_packet_number() TO service_role;


-- ============================================================================
-- MIGRATION FILE: 20260908100817_6ee93988-08d0-47ad-b57f-135e54b7d801.sql
-- ============================================================================

UPDATE public.charge_master SET status = 'inactive', updated_at = now() WHERE name ILIKE '%document%';

INSERT INTO public.charge_master (name, charge_type, value, deduct_at_disbursement, status)
SELECT 'Processing Fees', 'percentage', 0.5, true, 'active'
WHERE NOT EXISTS (SELECT 1 FROM public.charge_master WHERE name ILIKE '%processing%');

INSERT INTO public.charge_master (name, charge_type, value, deduct_at_disbursement, status)
SELECT 'Renewal Charges', 'percentage', 0.25, true, 'active'
WHERE NOT EXISTS (SELECT 1 FROM public.charge_master WHERE name ILIKE '%renewal%');

UPDATE public.charge_master SET status = 'active', charge_type = 'percentage', updated_at = now()
WHERE name ILIKE '%processing%' OR name ILIKE '%renewal%';

CREATE UNIQUE INDEX IF NOT EXISTS loan_applications_loan_id_key ON public.loan_applications (loan_id);
CREATE UNIQUE INDEX IF NOT EXISTS loan_applications_packet_number_key ON public.loan_applications (packet_number);


-- ============================================================================
-- MIGRATION FILE: 20260908111406_4e07b9bb-59fe-495f-bb7e-836023424188.sql
-- ============================================================================

GRANT EXECUTE ON FUNCTION public.is_super_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;


-- ============================================================================
-- MIGRATION FILE: 20260908124728_34eb0b23-9987-49aa-a80d-f94dcfa1e95b.sql
-- ============================================================================

GRANT EXECUTE ON FUNCTION public.can_view_loan(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_edit_loan(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_permissions() TO authenticated;


-- ============================================================================
-- MIGRATION FILE: 20260910000001_phase2_schema_foundations.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000001
-- Phase 2: Core Database Schema Foundations & Extensions
-- ============================================================================

-- 1. Rate Per Gram (RPG) Master & History Table
CREATE TABLE IF NOT EXISTS public.rpg_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rate_per_gram numeric(12,2) NOT NULL CHECK (rate_per_gram > 0),
  carat integer NOT NULL DEFAULT 22 CHECK (carat BETWEEN 1 AND 24),
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  status public.record_status NOT NULL DEFAULT 'active',
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rpg_rates_active_idx ON public.rpg_rates (status, effective_from DESC);
GRANT SELECT, INSERT, UPDATE ON public.rpg_rates TO authenticated;
GRANT ALL ON public.rpg_rates TO service_role;
ALTER TABLE public.rpg_rates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "staff read rpg rates" ON public.rpg_rates FOR SELECT TO authenticated USING (true);
CREATE POLICY "super user write rpg rates" ON public.rpg_rates FOR ALL TO authenticated USING (public.is_super_user()) WITH CHECK (public.is_super_user());

-- Helper function to fetch current active RPG rate
CREATE OR REPLACE FUNCTION public.current_rpg_rate()
RETURNS numeric
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT rate_per_gram FROM public.rpg_rates
  WHERE status = 'active'
    AND effective_from <= now()
    AND (effective_to IS NULL OR effective_to > now())
  ORDER BY effective_from DESC LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.current_rpg_rate() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_rpg_rate() TO authenticated, service_role;

-- 2. Loan Asset Release Log (Part Release Tracking)
CREATE TABLE IF NOT EXISTS public.loan_asset_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES public.loan_assets(id) ON DELETE CASCADE,
  released_by uuid NOT NULL REFERENCES auth.users(id),
  release_date timestamptz NOT NULL DEFAULT now(),
  reason text,
  reference_transaction_id uuid REFERENCES public.loan_transactions(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_asset_releases_loan_idx ON public.loan_asset_releases (loan_application_id);
GRANT SELECT, INSERT ON public.loan_asset_releases TO authenticated;
GRANT ALL ON public.loan_asset_releases TO service_role;
ALTER TABLE public.loan_asset_releases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read asset releases" ON public.loan_asset_releases FOR SELECT TO authenticated
  USING (public.can_view_loan(loan_application_id));
CREATE POLICY "create asset releases" ON public.loan_asset_releases FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'repayment.create'));

-- Add asset release status column to loan_assets if not exists
ALTER TABLE public.loan_assets ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pledged' CHECK (status IN ('pledged', 'released'));

-- 3. Loan Renewals Lineage Table
CREATE TABLE IF NOT EXISTS public.loan_renewals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  old_loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id),
  new_loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id),
  renewed_by uuid NOT NULL REFERENCES auth.users(id),
  renewal_date timestamptz NOT NULL DEFAULT now(),
  reason text,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (old_loan_application_id, new_loan_application_id)
);

CREATE INDEX IF NOT EXISTS loan_renewals_old_idx ON public.loan_renewals (old_loan_application_id);
CREATE INDEX IF NOT EXISTS loan_renewals_new_idx ON public.loan_renewals (new_loan_application_id);
GRANT SELECT, INSERT ON public.loan_renewals TO authenticated;
GRANT ALL ON public.loan_renewals TO service_role;
ALTER TABLE public.loan_renewals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read renewals" ON public.loan_renewals FOR SELECT TO authenticated
  USING (public.can_view_loan(old_loan_application_id) OR public.can_view_loan(new_loan_application_id));
CREATE POLICY "create renewals" ON public.loan_renewals FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'loan.create'));

-- 4. Formal Audit Log Tables for Loan Approvals & Disbursements
CREATE TABLE IF NOT EXISTS public.loan_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('approve', 'reject')),
  sanctioned_amount numeric(14,2),
  roi numeric(6,3),
  tenure_months integer,
  remarks text,
  decided_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_approvals_loan_idx ON public.loan_approvals (loan_application_id);
GRANT SELECT, INSERT ON public.loan_approvals TO authenticated;
GRANT ALL ON public.loan_approvals TO service_role;
ALTER TABLE public.loan_approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read approvals" ON public.loan_approvals FOR SELECT TO authenticated
  USING (public.can_view_loan(loan_application_id));
CREATE POLICY "create approvals" ON public.loan_approvals FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'loan.approve'));

CREATE TABLE IF NOT EXISTS public.loan_disbursements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  disbursed_amount numeric(14,2) NOT NULL CHECK (disbursed_amount > 0),
  disbursal_mode public.disbursal_mode NOT NULL,
  reference text,
  cash_denominations jsonb DEFAULT '[]'::jsonb,
  disbursed_by uuid NOT NULL REFERENCES auth.users(id),
  disbursed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_disbursements_loan_idx ON public.loan_disbursements (loan_application_id);
GRANT SELECT, INSERT ON public.loan_disbursements TO authenticated;
GRANT ALL ON public.loan_disbursements TO service_role;
ALTER TABLE public.loan_disbursements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read disbursements" ON public.loan_disbursements FOR SELECT TO authenticated
  USING (public.can_view_loan(loan_application_id));
CREATE POLICY "create disbursements" ON public.loan_disbursements FOR INSERT TO authenticated
  WITH CHECK (public.has_permission(auth.uid(), 'loan.disburse'));

-- 5. Extend Transaction Ledger with Cash Denominations
ALTER TABLE public.loan_transactions ADD COLUMN IF NOT EXISTS cash_denominations jsonb DEFAULT '[]'::jsonb;

-- 6. Name Normalization Trigger for Customers
CREATE OR REPLACE FUNCTION public.normalize_customer_names()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.first_name IS NOT NULL THEN
    NEW.first_name = initcap(trim(NEW.first_name));
  END IF;
  IF NEW.middle_name IS NOT NULL THEN
    NEW.middle_name = initcap(trim(NEW.middle_name));
  END IF;
  IF NEW.last_name IS NOT NULL THEN
    NEW.last_name = initcap(trim(NEW.last_name));
  END IF;
  IF NEW.father_name IS NOT NULL THEN
    NEW.father_name = initcap(trim(NEW.father_name));
  END IF;
  IF NEW.mother_name IS NOT NULL THEN
    NEW.mother_name = initcap(trim(NEW.mother_name));
  END IF;
  IF NEW.spouse_name IS NOT NULL THEN
    NEW.spouse_name = initcap(trim(NEW.spouse_name));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS customers_normalize_names ON public.customers;
CREATE TRIGGER customers_normalize_names
  BEFORE INSERT OR UPDATE ON public.customers
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_customer_names();

-- 7. Gold Valuation & Calculation Stored Functions
CREATE OR REPLACE FUNCTION public.calculate_asset_net_weight(_gross numeric, _stone numeric)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT GREATEST(0, round(coalesce(_gross, 0) - coalesce(_stone, 0), 3))
$$;

CREATE OR REPLACE FUNCTION public.calculate_asset_22c_weight(_net_weight numeric, _carat integer)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT round((coalesce(_net_weight, 0) * coalesce(_carat, 22)::numeric) / 22.0, 3)
$$;

CREATE OR REPLACE FUNCTION public.calculate_asset_amount(_weight_22c numeric, _rpg numeric)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT round(coalesce(_weight_22c, 0) * coalesce(_rpg, 0), 2)
$$;

REVOKE ALL ON FUNCTION public.calculate_asset_net_weight(numeric, numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.calculate_asset_22c_weight(numeric, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.calculate_asset_amount(numeric, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.calculate_asset_net_weight(numeric, numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.calculate_asset_22c_weight(numeric, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.calculate_asset_amount(numeric, numeric) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260910000002_phase3_rbac_auth.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000002
-- Phase 3 & 4: Authentication, RBAC & Storage Security Refinements
-- ============================================================================

-- 1. Ensure default seed RPG rate exists matching current active gold rate
INSERT INTO public.rpg_rates (rate_per_gram, carat, status)
SELECT 6500.00, 22, 'active'
WHERE NOT EXISTS (SELECT 1 FROM public.rpg_rates WHERE status = 'active');

-- 2. Enhanced RBAC Permission Check Functions
CREATE OR REPLACE FUNCTION public.check_user_permission(_user_id uuid, _code text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Super user bypass check
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'super_user') THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.user_roles ur
    JOIN public.role_permissions rp ON rp.role = ur.role
    WHERE ur.user_id = _user_id AND rp.permission_code = _code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_user_permission(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_user_permission(uuid, text) TO authenticated, service_role;

-- 3. Storage Bucket Security Policies Refinement for Signed URLs
-- Ensure buckets exist and RLS policies allow authenticated staff to read private signed objects
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  ('loan-assets', 'loan-assets', false, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('customer-photos', 'customer-photos', false, 5242880, ARRAY['image/jpeg','image/png','image/webp']),
  ('kyc-documents', 'kyc-documents', false, 5242880, ARRAY['image/jpeg','image/png','image/webp','application/pdf']),
  ('loan-documents', 'loan-documents', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false;

-- Re-apply storage policies cleanly
DROP POLICY IF EXISTS "staff read loan files" ON storage.objects;
DROP POLICY IF EXISTS "staff upload loan files" ON storage.objects;
DROP POLICY IF EXISTS "staff update loan files" ON storage.objects;
DROP POLICY IF EXISTS "staff delete loan files" ON storage.objects;

CREATE POLICY "staff read loan files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND public.has_permission(auth.uid(),'loan.view'));

CREATE POLICY "staff upload loan files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND (public.has_permission(auth.uid(),'loan.create') OR public.has_permission(auth.uid(),'loan.edit')));

CREATE POLICY "staff update loan files" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND public.has_permission(auth.uid(),'loan.edit'))
  WITH CHECK (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND public.has_permission(auth.uid(),'loan.edit'));

CREATE POLICY "staff delete loan files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('loan-assets','customer-photos','kyc-documents','loan-documents') AND public.has_permission(auth.uid(),'loan.edit'));


-- ============================================================================
-- MIGRATION FILE: 20260910000003_financial_rpc_functions.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000003
-- Phase 5 to 14: Server-Authoritative Financial Calculation Engine & Atomic RPC Procedures
-- ============================================================================

-- Helper: Atomic Receipt Number Generator
CREATE SEQUENCE IF NOT EXISTS public.receipt_number_seq START WITH 10001 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.generate_receipt_number()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN 'RCT-' || to_char(now(), 'YYYYMMDD') || '-' || nextval('public.receipt_number_seq')::text;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_receipt_number() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_receipt_number() TO authenticated, service_role;


-- 1. RPC: Submit / Draft Loan Application
CREATE OR REPLACE FUNCTION public.rpc_submit_loan_application(
  p_sales_person_id uuid,
  p_draft jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_id uuid;
  v_application_id uuid;
  v_loan_id text;
  v_packet_number text;
  v_ornaments jsonb;
  v_ornament jsonb;
  v_photos jsonb;
  v_photo jsonb;
  v_charges jsonb;
  v_charge jsonb;
  v_bank jsonb;
  v_cust jsonb;
  v_addr jsonb;
  v_kyc_list jsonb;
  v_kyc_item jsonb;
  
  v_gross numeric := 0;
  v_stone numeric := 0;
  v_net numeric := 0;
  v_weight_22c numeric := 0;
  v_ornament_val numeric := 0;
  
  v_tot_gross numeric := 0;
  v_tot_stone numeric := 0;
  v_tot_net numeric := 0;
  v_tot_22c numeric := 0;
  v_tot_gold_val numeric := 0;
  v_tot_charges numeric := 0;
  
  v_loan_amount numeric;
  v_roi numeric;
  v_tenure integer;
  v_rpg numeric;
  v_submit boolean;
  v_status public.loan_status;
  v_idx integer := 1;
BEGIN
  -- Permission Check
  IF NOT public.has_permission(p_sales_person_id, 'loan.create') THEN
    RAISE EXCEPTION 'You do not have permission to create loan applications.';
  END IF;

  v_cust := p_draft->'customer';
  v_addr := p_draft->'address';
  v_kyc_list := coalesce(p_draft->'kyc', '[]'::jsonb);
  v_ornaments := coalesce(p_draft->'ornaments', '[]'::jsonb);
  v_photos := coalesce(p_draft->'assetPhotos', '[]'::jsonb);
  v_charges := coalesce(p_draft->'charges', '[]'::jsonb);
  v_bank := p_draft->'bank';
  v_submit := coalesce((p_draft->>'submit')::boolean, false);
  
  v_loan_amount := (p_draft->'loan'->>'loanAmount')::numeric;
  v_roi := (p_draft->'loan'->>'roi')::numeric;
  v_tenure := (p_draft->'loan'->>'tenureMonths')::integer;
  v_rpg := (p_draft->'loan'->>'goldRatePerGram')::numeric;
  
  v_loan_id := trim(p_draft->'loan'->>'loanId');
  v_packet_number := trim(p_draft->'loan'->>'packetNumber');

  -- Customer Upsert by Mobile
  SELECT id INTO v_customer_id FROM public.customers WHERE mobile = trim(v_cust->>'mobile');
  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (
      first_name, middle_name, last_name, father_name, mother_name, spouse_name,
      date_of_birth, gender, marital_status, education, occupation_type,
      purpose_of_loan, purpose_other, mobile, photo_path, created_by
    ) VALUES (
      trim(v_cust->>'firstName'), nullif(trim(v_cust->>'middleName'), ''), nullif(trim(v_cust->>'lastName'), ''),
      nullif(trim(v_cust->>'fatherName'), ''), nullif(trim(v_cust->>'motherName'), ''), nullif(trim(v_cust->>'spouseName'), ''),
      (v_cust->>'dateOfBirth')::date, (v_cust->>'gender')::public.gender_type, (v_cust->>'maritalStatus')::public.marital_status,
      nullif(trim(v_cust->>'education'), ''), nullif(trim(v_cust->>'occupationType'), ''), nullif(trim(v_cust->>'purposeOfLoan'), ''),
      nullif(trim(v_cust->>'purposeOther'), ''), trim(v_cust->>'mobile'), nullif(trim(v_cust->>'photoPath'), ''), p_sales_person_id
    ) RETURNING id INTO v_customer_id;
  ELSE
    UPDATE public.customers SET
      first_name = trim(v_cust->>'firstName'),
      middle_name = nullif(trim(v_cust->>'middleName'), ''),
      last_name = nullif(trim(v_cust->>'lastName'), ''),
      father_name = nullif(trim(v_cust->>'fatherName'), ''),
      mother_name = nullif(trim(v_cust->>'motherName'), ''),
      spouse_name = nullif(trim(v_cust->>'spouseName'), ''),
      date_of_birth = (v_cust->>'dateOfBirth')::date,
      gender = (v_cust->>'gender')::public.gender_type,
      marital_status = (v_cust->>'maritalStatus')::public.marital_status,
      education = nullif(trim(v_cust->>'education'), ''),
      occupation_type = nullif(trim(v_cust->>'occupationType'), ''),
      purpose_of_loan = nullif(trim(v_cust->>'purposeOfLoan'), ''),
      purpose_other = nullif(trim(v_cust->>'purposeOther'), ''),
      photo_path = coalesce(nullif(trim(v_cust->>'photoPath'), ''), photo_path),
      updated_at = now()
    WHERE id = v_customer_id;
  END IF;

  -- Address Upsert
  DELETE FROM public.customer_addresses WHERE customer_id = v_customer_id;
  INSERT INTO public.customer_addresses (customer_id, line1, city, district, state, pincode)
  VALUES (v_customer_id, trim(v_addr->>'line1'), trim(v_addr->>'city'), nullif(trim(v_addr->>'district'),''), trim(v_addr->>'state'), trim(v_addr->>'pincode'));

  -- KYC Upsert
  FOR v_kyc_item IN SELECT * FROM jsonb_array_elements(v_kyc_list) LOOP
    IF NOT EXISTS (SELECT 1 FROM public.customer_kyc WHERE customer_id = v_customer_id AND document_type = trim(v_kyc_item->>'documentType')) THEN
      INSERT INTO public.customer_kyc (customer_id, document_type, document_number, document_name, file_path)
      VALUES (v_customer_id, trim(v_kyc_item->>'documentType'), trim(v_kyc_item->>'documentNumber'), nullif(trim(v_kyc_item->>'documentName'),''), nullif(trim(v_kyc_item->>'filePath'),''));
    END IF;
  END LOOP;

  -- Loan ID Uniqueness Validation
  IF v_loan_id IS NULL OR v_loan_id = '' THEN
    v_loan_id := public.next_loan_id();
  ELSIF EXISTS (SELECT 1 FROM public.loan_applications WHERE loan_id = v_loan_id) THEN
    RAISE EXCEPTION 'This Loan ID is already in use. A loan already exists with this ID.';
  END IF;

  -- Packet Number Uniqueness Validation
  IF v_packet_number IS NULL OR v_packet_number = '' THEN
    v_packet_number := public.next_packet_number();
  ELSIF EXISTS (SELECT 1 FROM public.loan_applications WHERE packet_number = v_packet_number) THEN
    RAISE EXCEPTION 'Packet number already exists. Please choose a unique packet number.';
  END IF;

  -- Calculate Ornaments Totals Server-Side
  FOR v_ornament IN SELECT * FROM jsonb_array_elements(v_ornaments) LOOP
    v_gross := (v_ornament->>'grossWeight')::numeric;
    v_stone := (v_ornament->>'stoneWeight')::numeric;
    IF v_stone > v_gross THEN
      RAISE EXCEPTION 'Stone weight cannot exceed gross weight for ornament %', v_ornament->>'itemName';
    END IF;
    v_net := public.calculate_asset_net_weight(v_gross, v_stone);
    v_weight_22c := public.calculate_asset_22c_weight(v_net, (v_ornament->>'carat')::integer);
    v_ornament_val := public.calculate_asset_amount(v_weight_22c, (v_ornament->>'ratePerGram')::numeric);

    v_tot_gross := v_tot_gross + v_gross;
    v_tot_stone := v_tot_stone + v_stone;
    v_tot_net := v_tot_net + v_net;
    v_tot_22c := v_tot_22c + v_weight_22c;
    v_tot_gold_val := v_tot_gold_val + v_ornament_val;
  END LOOP;

  IF v_loan_amount > v_tot_gold_val THEN
    RAISE EXCEPTION 'Loan amount cannot be more than the eligible amount from the ornaments appraised.';
  END IF;

  -- Calculate Charges
  FOR v_charge IN SELECT * FROM jsonb_array_elements(v_charges) LOOP
    IF v_charge->>'chargeType' = 'percentage' THEN
      v_tot_charges := v_tot_charges + round((v_loan_amount * (v_charge->>'value')::numeric) / 100.0, 2);
    ELSE
      v_tot_charges := v_tot_charges + (v_charge->>'value')::numeric;
    END IF;
  END LOOP;

  v_status := CASE WHEN v_submit THEN 'submitted'::public.loan_status ELSE 'draft'::public.loan_status END;

  -- Insert Loan Application Header
  INSERT INTO public.loan_applications (
    loan_id, packet_number, customer_id, branch_id, case_type, status,
    loan_amount, tenure_months, roi, interest_frequency, disbursal_mode,
    total_gross_weight, total_stone_weight, total_net_weight, total_22c_weight,
    total_gold_value, ltv_percent, total_charges, net_disbursement,
    gold_rate_per_gram, sales_person_id, submitted_at, remarks
  ) VALUES (
    v_loan_id, v_packet_number, v_customer_id, (p_draft->'loan'->>'branchId')::uuid,
    (p_draft->'loan'->>'caseType')::public.loan_case_type, v_status,
    v_loan_amount, v_tenure, v_roi, (p_draft->'loan'->>'interestFrequency')::public.interest_frequency,
    (p_draft->'loan'->>'disbursalMode')::public.disbursal_mode,
    v_tot_gross, v_tot_stone, v_tot_net, v_tot_22c, v_tot_gold_val,
    round((v_loan_amount / NULLIF(v_tot_gold_val, 0)) * 100, 2),
    v_tot_charges, round(v_loan_amount - v_tot_charges, 2), v_rpg,
    p_sales_person_id, CASE WHEN v_submit THEN now() ELSE NULL END,
    nullif(trim(p_draft->'loan'->>'remarks'), '')
  ) RETURNING id INTO v_application_id;

  -- Insert Assets
  v_idx := 1;
  FOR v_ornament IN SELECT * FROM jsonb_array_elements(v_ornaments) LOOP
    v_gross := (v_ornament->>'grossWeight')::numeric;
    v_stone := (v_ornament->>'stoneWeight')::numeric;
    v_net := public.calculate_asset_net_weight(v_gross, v_stone);
    v_weight_22c := public.calculate_asset_22c_weight(v_net, (v_ornament->>'carat')::integer);
    v_ornament_val := public.calculate_asset_amount(v_weight_22c, (v_ornament->>'ratePerGram')::numeric);

    INSERT INTO public.loan_assets (
      loan_application_id, sr_no, item_name, other_ornament_name, carat, quantity,
      rate_per_gram, gross_weight, stone_weight, net_weight, weight_22c, amount
    ) VALUES (
      v_application_id, v_idx, trim(v_ornament->>'itemName'), nullif(trim(v_ornament->>'otherOrnamentName'),''),
      (v_ornament->>'carat')::integer, (v_ornament->>'quantity')::integer, (v_ornament->>'ratePerGram')::numeric,
      v_gross, v_stone, v_net, v_weight_22c, v_ornament_val
    );
    v_idx := v_idx + 1;
  END LOOP;

  -- Insert Photos
  FOR v_photo IN SELECT * FROM jsonb_array_elements(v_photos) LOOP
    INSERT INTO public.loan_asset_photos (loan_application_id, file_path, caption, uploaded_by)
    VALUES (v_application_id, trim(v_photo->>'filePath'), nullif(trim(v_photo->>'caption'),''), p_sales_person_id);
  END LOOP;

  -- Insert Charges
  FOR v_charge IN SELECT * FROM jsonb_array_elements(v_charges) LOOP
    v_ornament_val := CASE WHEN v_charge->>'chargeType' = 'percentage' THEN round((v_loan_amount * (v_charge->>'value')::numeric)/100.0, 2) ELSE (v_charge->>'value')::numeric END;
    INSERT INTO public.loan_charges (loan_application_id, charge_master_id, name, charge_type, value, amount, deduct_at_disbursement)
    VALUES (v_application_id, nullif(v_charge->>'chargeMasterId','')::uuid, trim(v_charge->>'name'), (v_charge->>'chargeType')::public.charge_type, (v_charge->>'value')::numeric, v_ornament_val, coalesce((v_charge->>'deductAtDisbursement')::boolean, true));
  END LOOP;

  -- Insert Bank Details
  IF v_bank IS NOT NULL AND (v_bank->>'accountNumber') IS NOT NULL AND (v_bank->>'accountNumber') != '' THEN
    INSERT INTO public.loan_bank_details (
      loan_application_id, bank_id, bank_name, ifsc_code, branch_name, account_number, account_holder_name
    ) VALUES (
      v_application_id, nullif(v_bank->>'bankId','')::uuid, nullif(trim(v_bank->>'bankName'),''), nullif(trim(v_bank->>'ifscCode'),''),
      nullif(trim(v_bank->>'branchName'),''), trim(v_bank->>'accountNumber'), nullif(trim(v_bank->>'accountHolderName'),'')
    );
  END IF;

  -- Audit Log Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_sales_person_id, CASE WHEN v_submit THEN 'loan_submitted' ELSE 'loan_drafted' END, 'loan_applications', v_application_id::text, jsonb_build_object('loan_id', v_loan_id, 'status', v_status));

  RETURN jsonb_build_object('ok', true, 'applicationId', v_application_id, 'loanId', v_loan_id, 'packetNumber', v_packet_number);
END;
$$;


-- 2. RPC: Approve or Reject Loan
CREATE OR REPLACE FUNCTION public.rpc_approve_loan(
  p_application_id uuid,
  p_approver_id uuid,
  p_decision text,
  p_sanctioned_amount numeric,
  p_roi numeric,
  p_tenure_months integer,
  p_remarks text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan public.loan_applications%ROWTYPE;
  v_sanctioned numeric;
BEGIN
  IF NOT public.has_permission(p_approver_id, 'loan.approve') THEN
    RAISE EXCEPTION 'You do not have permission to approve loans.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('submitted', 'under_review') THEN
    RAISE EXCEPTION 'Only submitted applications can be reviewed/decided.';
  END IF;

  IF p_decision = 'reject' THEN
    IF p_remarks IS NULL OR trim(p_remarks) = '' THEN
      RAISE EXCEPTION 'Mandatory rejection remarks are required.';
    END IF;

    UPDATE public.loan_applications SET
      status = 'rejected',
      approved_by = p_approver_id,
      approved_at = now(),
      remarks = trim(p_remarks),
      updated_at = now()
    WHERE id = p_application_id;

    INSERT INTO public.loan_approvals (loan_application_id, decision, remarks, decided_by)
    VALUES (p_application_id, 'reject', trim(p_remarks), p_approver_id);

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (p_approver_id, 'loan_rejected', 'loan_applications', p_application_id::text, jsonb_build_object('remarks', p_remarks));

    RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' rejected successfully.');
  END IF;

  -- Sanction Approval
  v_sanctioned := coalesce(p_sanctioned_amount, v_loan.loan_amount);
  IF v_sanctioned > v_loan.total_gold_value THEN
    RAISE EXCEPTION 'Sanctioned amount cannot exceed total gold value (₹%).', v_loan.total_gold_value;
  END IF;

  UPDATE public.loan_applications SET
    status = 'approved',
    loan_amount = v_sanctioned,
    roi = coalesce(p_roi, v_loan.roi),
    tenure_months = coalesce(p_tenure_months, v_loan.tenure_months),
    approved_by = p_approver_id,
    approved_at = now(),
    remarks = nullif(trim(p_remarks), ''),
    updated_at = now()
  WHERE id = p_application_id;

  INSERT INTO public.loan_approvals (loan_application_id, decision, sanctioned_amount, roi, tenure_months, remarks, decided_by)
  VALUES (p_application_id, 'approve', v_sanctioned, coalesce(p_roi, v_loan.roi), coalesce(p_tenure_months, v_loan.tenure_months), nullif(trim(p_remarks),''), p_approver_id);

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_approver_id, 'loan_approved', 'loan_applications', p_application_id::text, jsonb_build_object('sanctioned_amount', v_sanctioned));

  RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' approved successfully.');
END;
$$;


-- 3. RPC: Disburse Loan
CREATE OR REPLACE FUNCTION public.rpc_disburse_loan(
  p_application_id uuid,
  p_disburser_id uuid,
  p_mode public.disbursal_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan public.loan_applications%ROWTYPE;
  v_account_id uuid;
  v_schedule_id uuid;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_monthly_interest numeric;
  v_due_date date;
  v_i integer;
BEGIN
  IF NOT public.has_permission(p_disburser_id, 'loan.disburse') THEN
    RAISE EXCEPTION 'You do not have permission to disburse loans.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('approved', 'pending_disbursal') THEN
    RAISE EXCEPTION 'Only approved loans can be disbursed.';
  END IF;

  -- Validate Cash Denomination vs Net Disbursement
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations details are mandatory for cash disbursement.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != v_loan.net_disbursement THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match net disbursement amount (₹%).', v_denom_sum, v_loan.net_disbursement;
    END IF;
  ELSE
    IF p_reference IS NULL OR trim(p_reference) = '' THEN
      RAISE EXCEPTION 'Transaction reference/UTR number is mandatory for non-cash disbursement.';
    END IF;
  END IF;

  -- Update Loan Application Status
  UPDATE public.loan_applications SET
    status = 'disbursed',
    disbursed_at = now(),
    maturity_date = (current_date + (v_loan.tenure_months || ' months')::interval)::date,
    updated_at = now()
  WHERE id = p_application_id;

  -- Upsert Loan Account
  INSERT INTO public.loan_accounts (
    loan_application_id, loan_id, disbursed_amount, disbursement_date, maturity_date, emi_amount, status
  ) VALUES (
    p_application_id, v_loan.loan_id, v_loan.loan_amount, current_date,
    (current_date + (v_loan.tenure_months || ' months')::interval)::date,
    round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2), 'active'
  ) ON CONFLICT (loan_application_id) DO UPDATE SET
    disbursed_amount = EXCLUDED.disbursed_amount,
    disbursement_date = EXCLUDED.disbursement_date,
    maturity_date = EXCLUDED.maturity_date,
    status = 'active',
    updated_at = now()
  RETURNING id INTO v_account_id;

  -- Create Repayment Schedule Header
  INSERT INTO public.repayment_schedules (
    loan_application_id, version, is_current, start_date, interval_days, generated_by
  ) VALUES (
    p_application_id, 1, true, current_date, 30, p_disburser_id
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments
  v_monthly_interest := round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2);
  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := (current_date + (v_i || ' months')::interval)::date;
    INSERT INTO public.repayment_schedule_items (
      schedule_id, installment_no, due_date, principal, interest, fees, total_due, closing_principal, status
    ) VALUES (
      v_schedule_id, v_i, v_due_date,
      CASE WHEN v_i = v_loan.tenure_months THEN v_loan.loan_amount ELSE 0 END,
      v_monthly_interest, 0,
      (CASE WHEN v_i = v_loan.tenure_months THEN v_loan.loan_amount ELSE 0 END) + v_monthly_interest,
      v_loan.loan_amount, 'pending'
    );
  END LOOP;

  -- Ledger Posting
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'disbursement', current_date, v_loan.net_disbursement, 1,
    CASE WHEN p_mode = 'cash' THEN 'cash'::public.payment_mode ELSE 'bank_transfer'::public.payment_mode END,
    nullif(trim(p_reference),''), 'Loan Disbursement', coalesce(p_denominations, '[]'::jsonb), p_disburser_id
  ) RETURNING id INTO v_txn_id;

  -- Disbursement Audit Record
  INSERT INTO public.loan_disbursements (
    loan_application_id, disbursed_amount, disbursal_mode, reference, cash_denominations, disbursed_by
  ) VALUES (
    p_application_id, v_loan.net_disbursement, p_mode, nullif(trim(p_reference),''), coalesce(p_denominations, '[]'::jsonb), p_disburser_id
  );

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_disburser_id, 'loan_disbursed', 'loan_applications', p_application_id::text, jsonb_build_object('net_disbursement', v_loan.net_disbursement, 'mode', p_mode));

  RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' disbursed successfully.');
END;
$$;


-- 4. RPC: Record Interest Collection
CREATE OR REPLACE FUNCTION public.rpc_record_interest_collection(
  p_application_id uuid,
  p_user_id uuid,
  p_amount numeric,
  p_mode public.payment_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan public.loan_applications%ROWTYPE;
  v_txn_id uuid;
  v_receipt_no text;
  v_denom_sum numeric := 0;
  v_denom jsonb;
BEGIN
  IF NOT public.has_permission(p_user_id, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record repayments.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Interest collection amount must be positive.';
  END IF;

  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are required for cash interest collection.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match payment amount (₹%).', v_denom_sum, p_amount;
    END IF;
  ELSE
    IF p_reference IS NULL OR trim(p_reference) = '' THEN
      RAISE EXCEPTION 'Reference/UTR number is required for bank transfer interest collection.';
    END IF;
  END IF;

  v_receipt_no := public.generate_receipt_number();

  -- Post Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'repayment', current_date, p_amount, -1, p_mode,
    coalesce(nullif(trim(p_reference),''), v_receipt_no), 'Interest Collection - ' || v_receipt_no, coalesce(p_denominations, '[]'::jsonb), p_user_id
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Interest split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, 0, p_amount, 0, 0);

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_user_id, 'interest_collected', 'loan_transactions', v_txn_id::text, jsonb_build_object('amount', p_amount, 'receipt', v_receipt_no));

  RETURN jsonb_build_object('ok', true, 'message', 'Interest payment of ₹' || p_amount || ' recorded successfully.', 'receiptNumber', v_receipt_no);
END;
$$;


-- 5. RPC: Record Part Payment
CREATE OR REPLACE FUNCTION public.rpc_record_part_payment(
  p_application_id uuid,
  p_user_id uuid,
  p_principal_amount numeric,
  p_mode public.payment_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan public.loan_applications%ROWTYPE;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
BEGIN
  IF NOT public.has_permission(p_user_id, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record part payments.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF p_principal_amount <= 0 THEN
    RAISE EXCEPTION 'Part payment amount must be positive.';
  END IF;

  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are required for cash part payment.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_principal_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match part payment amount (₹%).', v_denom_sum, p_principal_amount;
    END IF;
  ELSE
    IF p_reference IS NULL OR trim(p_reference) = '' THEN
      RAISE EXCEPTION 'Reference/UTR number is required for bank transfer part payment.';
    END IF;
  END IF;

  -- Post Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'prepayment', current_date, p_principal_amount, -1, p_mode,
    nullif(trim(p_reference),''), 'Part Payment Principal Reduction', coalesce(p_denominations, '[]'::jsonb), p_user_id
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Principal split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, p_principal_amount, 0, 0, 0);

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_user_id, 'part_payment_recorded', 'loan_transactions', v_txn_id::text, jsonb_build_object('principal_repaid', p_principal_amount));

  RETURN jsonb_build_object('ok', true, 'message', 'Part payment of ₹' || p_principal_amount || ' applied to principal successfully.');
END;
$$;


-- Grants Execution to authenticated users
GRANT EXECUTE ON FUNCTION public.rpc_submit_loan_application(uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_approve_loan(uuid, uuid, text, numeric, numeric, integer, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_record_interest_collection(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260910000004_phase45_status_enum_security.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000004
-- Phase 4.5: Loan Status Enum Expansion & Security Hardening
-- ============================================================================

-- 1. Expand public.loan_status enum with missing operational states
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'pending_disbursal';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'partially_paid';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'pending_foreclosure';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'renewed';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'expired';
ALTER TYPE public.loan_status ADD VALUE IF NOT EXISTS 'cancelled';

-- 2. Audit Log Append-Only Protection Policy Hardening
-- Explicitly block UPDATE and DELETE on audit_logs for all authenticated users
DROP POLICY IF EXISTS "audit update block" ON public.audit_logs;
DROP POLICY IF EXISTS "audit delete block" ON public.audit_logs;

CREATE POLICY "audit update block" ON public.audit_logs FOR UPDATE TO authenticated USING (false) WITH CHECK (false);
CREATE POLICY "audit delete block" ON public.audit_logs FOR DELETE TO authenticated USING (false);

-- 3. Strict State Transition Validation Helper
CREATE OR REPLACE FUNCTION public.is_valid_loan_state_transition(_old_status public.loan_status, _new_status public.loan_status)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _old_status = 'draft' AND _new_status IN ('submitted', 'cancelled') THEN true
    WHEN _old_status = 'submitted' AND _new_status IN ('under_review', 'approved', 'rejected', 'cancelled') THEN true
    WHEN _old_status = 'under_review' AND _new_status IN ('approved', 'rejected', 'cancelled') THEN true
    WHEN _old_status = 'approved' AND _new_status IN ('pending_disbursal', 'disbursed', 'cancelled') THEN true
    WHEN _old_status = 'pending_disbursal' AND _new_status IN ('disbursed', 'cancelled') THEN true
    WHEN _old_status = 'disbursed' AND _new_status IN ('active', 'closed') THEN true
    WHEN _old_status = 'active' AND _new_status IN ('partially_paid', 'pending_foreclosure', 'foreclosed', 'closed', 'renewed', 'expired') THEN true
    WHEN _old_status = 'partially_paid' AND _new_status IN ('active', 'pending_foreclosure', 'foreclosed', 'closed', 'renewed', 'expired') THEN true
    WHEN _old_status = 'pending_foreclosure' AND _new_status IN ('foreclosed', 'closed', 'active') THEN true
    ELSE false
  END;
$$;

REVOKE ALL ON FUNCTION public.is_valid_loan_state_transition(public.loan_status, public.loan_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_valid_loan_state_transition(public.loan_status, public.loan_status) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260910000005_phase7_repayment_engine.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000005
-- Phase 7: Repayment Schedule Recalculation Engine
-- ============================================================================

-- PL/pgSQL Procedure: Multi-Version Repayment Schedule Recalculation
CREATE OR REPLACE FUNCTION public.rpc_generate_repayment_schedule(
  p_application_id uuid,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan public.loan_applications%ROWTYPE;
  v_max_version integer := 0;
  v_new_version integer := 1;
  v_schedule_id uuid;
  v_principal_repaid numeric := 0;
  v_outstanding_principal numeric;
  v_monthly_interest numeric;
  v_start_date date;
  v_due_date date;
  v_i integer;
BEGIN
  -- Permission check
  IF NOT (public.has_permission(p_user_id, 'loan.disburse') OR public.has_permission(p_user_id, 'repayment.create') OR public.has_permission(p_user_id, 'loan.create')) THEN
    RAISE EXCEPTION 'You do not have permission to generate repayment schedules.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  -- Calculate total principal repaid from transaction allocations
  SELECT coalesce(SUM(lta.principal), 0) INTO v_principal_repaid
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));

  -- Get current max schedule version
  SELECT coalesce(MAX(version), 0) INTO v_max_version
  FROM public.repayment_schedules
  WHERE loan_application_id = p_application_id;

  v_new_version := v_max_version + 1;

  -- Retire previous current schedules
  UPDATE public.repayment_schedules
  SET is_current = false
  WHERE loan_application_id = p_application_id AND is_current = true;

  v_start_date := coalesce(v_loan.disbursed_at::date, current_date);

  -- Insert new versioned schedule header
  INSERT INTO public.repayment_schedules (
    loan_application_id, version, is_current, start_date, interval_days, generated_by
  ) VALUES (
    p_application_id, v_new_version, true, v_start_date, 30, p_user_id
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments
  v_monthly_interest := round((v_outstanding_principal * v_loan.roi) / 1200.0, 2);

  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := (v_start_date + (v_i || ' months')::interval)::date;

    INSERT INTO public.repayment_schedule_items (
      schedule_id, installment_no, due_date, principal, interest, fees, total_due, closing_principal, status
    ) VALUES (
      v_schedule_id, v_i, v_due_date,
      CASE WHEN v_i = v_loan.tenure_months THEN v_outstanding_principal ELSE 0 END,
      v_monthly_interest, 0,
      (CASE WHEN v_i = v_loan.tenure_months THEN v_outstanding_principal ELSE 0 END) + v_monthly_interest,
      v_outstanding_principal, 'pending'
    );
  END LOOP;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (p_user_id, 'schedule_regenerated', 'repayment_schedules', v_schedule_id::text, jsonb_build_object('version', v_new_version, 'outstanding_principal', v_outstanding_principal));

  RETURN jsonb_build_object('ok', true, 'scheduleId', v_schedule_id, 'version', v_new_version, 'outstandingPrincipal', v_outstanding_principal);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_generate_repayment_schedule(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_generate_repayment_schedule(uuid, uuid) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260910000006_phase71_integrity_hardening.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000006
-- Phase 7.1: Repayment & Financial Integrity Hardening
-- ============================================================================

-- 1. State Machine Hardening: BEFORE UPDATE Trigger on loan_applications
CREATE OR REPLACE FUNCTION public.trg_enforce_loan_state_transition()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    IF NOT public.is_valid_loan_state_transition(OLD.status, NEW.status) THEN
      RAISE EXCEPTION 'Illegal loan state transition from % to %.', OLD.status, NEW.status;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_loan_state_transition ON public.loan_applications;
CREATE TRIGGER check_loan_state_transition
  BEFORE UPDATE ON public.loan_applications
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_enforce_loan_state_transition();


-- 2. Current Schedule Single-Active Partial Unique Index
CREATE UNIQUE INDEX IF NOT EXISTS one_current_schedule_per_loan
  ON public.repayment_schedules (loan_application_id)
  WHERE (is_current = true);


-- 3. Security Helper: User Identity Validation Function
CREATE OR REPLACE FUNCTION public.validate_user_identity(p_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_session_user uuid;
BEGIN
  v_session_user := auth.uid();
  IF v_session_user IS NOT NULL AND v_session_user != '00000000-0000-0000-0000-000000000000'::uuid THEN
    IF p_user_id IS NOT NULL AND p_user_id != v_session_user THEN
      RAISE EXCEPTION 'User identity mismatch: authenticated session user % cannot execute operation as user %.', v_session_user, p_user_id;
    END IF;
    RETURN v_session_user;
  END IF;
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User ID is mandatory for financial operations.';
  END IF;
  RETURN p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.validate_user_identity(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_user_identity(uuid) TO authenticated, service_role;


-- 4. Hardened Multi-Version Repayment Schedule Recalculation RPC
CREATE OR REPLACE FUNCTION public.rpc_generate_repayment_schedule(
  p_application_id uuid,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_max_version integer := 0;
  v_new_version integer := 1;
  v_schedule_id uuid;
  v_principal_repaid numeric := 0;
  v_outstanding_principal numeric;
  v_monthly_interest numeric;
  v_start_date date;
  v_due_date date;
  v_i integer;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- Permission Check
  IF NOT (public.has_permission(v_acting_user, 'loan.disburse') OR public.has_permission(v_acting_user, 'repayment.create') OR public.has_permission(v_acting_user, 'loan.create')) THEN
    RAISE EXCEPTION 'You do not have permission to generate repayment schedules.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  -- Calculate total principal repaid from transaction allocations
  SELECT coalesce(SUM(lta.principal), 0) INTO v_principal_repaid
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));

  -- Get current max schedule version with explicit query
  SELECT coalesce(MAX(version), 0) INTO v_max_version
  FROM public.repayment_schedules
  WHERE loan_application_id = p_application_id;

  v_new_version := v_max_version + 1;

  -- Retire previous current schedules
  UPDATE public.repayment_schedules
  SET is_current = false
  WHERE loan_application_id = p_application_id AND is_current = true;

  v_start_date := coalesce(v_loan.disbursed_at::date, current_date);

  -- Insert new versioned schedule header
  INSERT INTO public.repayment_schedules (
    loan_application_id, version, is_current, start_date, interval_days, generated_by
  ) VALUES (
    p_application_id, v_new_version, true, v_start_date, 30, v_acting_user
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments (30-day intervals)
  v_monthly_interest := round((v_outstanding_principal * v_loan.roi) / 1200.0, 2);

  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := v_start_date + (30 * v_i);

    INSERT INTO public.repayment_schedule_items (
      schedule_id, installment_no, due_date, principal, interest, fees, total_due, closing_principal, status
    ) VALUES (
      v_schedule_id, v_i, v_due_date,
      CASE WHEN v_i = v_loan.tenure_months THEN v_outstanding_principal ELSE 0 END,
      v_monthly_interest, 0,
      (CASE WHEN v_i = v_loan.tenure_months THEN v_outstanding_principal ELSE 0 END) + v_monthly_interest,
      v_outstanding_principal, 'pending'
    );
  END LOOP;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'schedule_regenerated', 'repayment_schedules', v_schedule_id::text, jsonb_build_object('version', v_new_version, 'outstanding_principal', v_outstanding_principal));

  RETURN jsonb_build_object('ok', true, 'scheduleId', v_schedule_id, 'version', v_new_version, 'outstandingPrincipal', v_outstanding_principal);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_generate_repayment_schedule(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_generate_repayment_schedule(uuid, uuid) TO authenticated, service_role;


-- 5. Harden Part Payment RPC to also trigger schedule regeneration
CREATE OR REPLACE FUNCTION public.rpc_record_part_payment(
  p_application_id uuid,
  p_user_id uuid,
  p_principal_amount numeric,
  p_mode public.payment_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_sched_res jsonb;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  IF NOT public.has_permission(v_acting_user, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record part payments.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF p_principal_amount <= 0 THEN
    RAISE EXCEPTION 'Part payment amount must be positive.';
  END IF;

  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are required for cash part payment.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_principal_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match part payment amount (₹%).', v_denom_sum, p_principal_amount;
    END IF;
  ELSE
    IF p_reference IS NULL OR trim(p_reference) = '' THEN
      RAISE EXCEPTION 'Reference/UTR number is required for bank transfer part payment.';
    END IF;
  END IF;

  -- Post Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'prepayment', current_date, p_principal_amount, -1, p_mode,
    nullif(trim(p_reference),''), 'Part Payment Principal Reduction', coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Principal split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, p_principal_amount, 0, 0, 0);

  -- Update loan application status to partially_paid if active
  IF v_loan.status = 'active' THEN
    UPDATE public.loan_applications SET status = 'partially_paid', updated_at = now() WHERE id = p_application_id;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'part_payment_recorded', 'loan_transactions', v_txn_id::text, jsonb_build_object('principal_repaid', p_principal_amount));

  -- Automatically regenerate repayment schedule for updated outstanding principal
  v_sched_res := public.rpc_generate_repayment_schedule(p_application_id, v_acting_user);

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Part payment of ₹' || p_principal_amount || ' applied to principal successfully.',
    'newScheduleVersion', v_sched_res->'version',
    'outstandingPrincipal', v_sched_res->'outstandingPrincipal'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260910000007_phase8_ledger_servicing_hardening.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000007
-- Phase 8: Repayment Servicing & Transaction Ledger Hardening
-- ============================================================================

-- 1. Immutable Ledger Hardening: Explicit Update and Delete Block Policies
DROP POLICY IF EXISTS "loan_transactions update block" ON public.loan_transactions;
DROP POLICY IF EXISTS "loan_transactions delete block" ON public.loan_transactions;
DROP POLICY IF EXISTS "loan_transaction_allocations update block" ON public.loan_transaction_allocations;
DROP POLICY IF EXISTS "loan_transaction_allocations delete block" ON public.loan_transaction_allocations;

CREATE POLICY "loan_transactions update block"
  ON public.loan_transactions FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "loan_transactions delete block"
  ON public.loan_transactions FOR DELETE TO authenticated USING (false);

CREATE POLICY "loan_transaction_allocations update block"
  ON public.loan_transaction_allocations FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "loan_transaction_allocations delete block"
  ON public.loan_transaction_allocations FOR DELETE TO authenticated USING (false);


-- 2. Single Authoritative Database Balance Derivation Procedure
CREATE OR REPLACE FUNCTION public.get_loan_balance_position(p_application_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan public.loan_applications%ROWTYPE;
  v_principal_repaid numeric := 0;
  v_interest_collected numeric := 0;
  v_fees_collected numeric := 0;
  v_penalties_collected numeric := 0;
  v_last_interest_date date;
  v_outstanding_principal numeric;
  v_accrual_from_date date;
  v_accrual_days integer;
  v_accrued_interest numeric;
  v_settlement_amount numeric;
BEGIN
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Loan application not found.');
  END IF;

  -- Derive all totals dynamically from immutable ledger transaction allocations
  SELECT
    coalesce(SUM(lta.principal), 0),
    coalesce(SUM(lta.interest), 0),
    coalesce(SUM(lta.fees), 0),
    coalesce(SUM(lta.penalty), 0)
  INTO
    v_principal_repaid,
    v_interest_collected,
    v_fees_collected,
    v_penalties_collected
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  -- Get date of last interest collection transaction if available
  SELECT MAX(lt.txn_date) INTO v_last_interest_date
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id AND lta.interest > 0;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));
  v_accrual_from_date := coalesce(v_last_interest_date, v_loan.disbursed_at::date, v_loan.created_at::date);
  v_accrual_days := GREATEST(0, current_date - v_accrual_from_date);
  v_accrued_interest := round((v_outstanding_principal * v_loan.roi * v_accrual_days) / 36500.0, 2);
  v_settlement_amount := round(v_outstanding_principal + v_accrued_interest, 2);

  RETURN jsonb_build_object(
    'ok', true,
    'applicationId', v_loan.id,
    'loanId', v_loan.loan_id,
    'status', v_loan.status,
    'sanctionedAmount', v_loan.loan_amount,
    'principalRepaid', v_principal_repaid,
    'principalOutstanding', v_outstanding_principal,
    'interestCollected', v_interest_collected,
    'feesCollected', v_fees_collected,
    'penaltiesCollected', v_penalties_collected,
    'interestAccrued', v_accrued_interest,
    'accrualFromDate', v_accrual_from_date,
    'accrualDays', v_accrual_days,
    'settlementAmount', v_settlement_amount,
    'maturityDate', v_loan.maturity_date
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_loan_balance_position(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_loan_balance_position(uuid) TO authenticated, service_role;


-- 3. Hardened Interest Collection RPC Procedure
CREATE OR REPLACE FUNCTION public.rpc_record_interest_collection(
  p_application_id uuid,
  p_user_id uuid,
  p_amount numeric,
  p_mode public.payment_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_txn_id uuid;
  v_receipt_no text;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_clean_ref text;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record repayments.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('active', 'partially_paid', 'disbursed') THEN
    RAISE EXCEPTION 'Repayments cannot be recorded for loans in status %.', v_loan.status;
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Interest collection amount must be positive.';
  END IF;

  v_clean_ref := nullif(trim(p_reference), '');

  -- Mode Validation & Idempotency / Duplicate Reference Protection
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are mandatory for cash interest collection.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match payment amount (₹%).', v_denom_sum, p_amount;
    END IF;
  ELSE
    IF v_clean_ref IS NULL THEN
      RAISE EXCEPTION 'Transaction reference / UTR number is mandatory for bank transfer interest collection.';
    END IF;
    -- Idempotency Protection: Duplicate reference check per loan
    IF EXISTS (
      SELECT 1 FROM public.loan_transactions
      WHERE loan_application_id = p_application_id
        AND reference = v_clean_ref
    ) THEN
      RAISE EXCEPTION 'A transaction with reference number "%" has already been recorded for this loan.', v_clean_ref;
    END IF;
  END IF;

  v_receipt_no := public.generate_receipt_number();

  -- Post Immutable Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'repayment', current_date, p_amount, -1, p_mode,
    coalesce(v_clean_ref, v_receipt_no), 'Interest Collection - ' || v_receipt_no, coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Interest split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, 0, p_amount, 0, 0);

  -- Audit Trail Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'interest_collected', 'loan_transactions', v_txn_id::text, jsonb_build_object('amount', p_amount, 'receiptNumber', v_receipt_no, 'paymentMode', p_mode));

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Interest payment of ₹' || p_amount || ' recorded successfully.',
    'receiptNumber', v_receipt_no,
    'transactionId', v_txn_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_record_interest_collection(uuid, uuid, numeric, public.payment_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_record_interest_collection(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;


-- 4. Hardened Part Payment RPC Procedure
CREATE OR REPLACE FUNCTION public.rpc_record_part_payment(
  p_application_id uuid,
  p_user_id uuid,
  p_principal_amount numeric,
  p_mode public.payment_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_principal_repaid numeric := 0;
  v_outstanding_principal numeric;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_clean_ref text;
  v_sched_res jsonb;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record part payments.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('active', 'partially_paid', 'disbursed') THEN
    RAISE EXCEPTION 'Part payments cannot be recorded for loans in status %.', v_loan.status;
  END IF;

  IF p_principal_amount <= 0 THEN
    RAISE EXCEPTION 'Part payment amount must be positive.';
  END IF;

  -- Calculate current principal outstanding
  SELECT coalesce(SUM(lta.principal), 0) INTO v_principal_repaid
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));

  -- Over-payment Validation
  IF p_principal_amount > v_outstanding_principal THEN
    RAISE EXCEPTION 'Part payment amount (₹%) cannot exceed outstanding principal (₹%).', p_principal_amount, v_outstanding_principal;
  END IF;

  v_clean_ref := nullif(trim(p_reference), '');

  -- Mode Validation & Idempotency / Duplicate Reference Protection
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are mandatory for cash part payment.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_principal_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match part payment amount (₹%).', v_denom_sum, p_principal_amount;
    END IF;
  ELSE
    IF v_clean_ref IS NULL THEN
      RAISE EXCEPTION 'Transaction reference / UTR number is mandatory for bank transfer part payment.';
    END IF;
    -- Idempotency Protection: Duplicate reference check per loan
    IF EXISTS (
      SELECT 1 FROM public.loan_transactions
      WHERE loan_application_id = p_application_id
        AND reference = v_clean_ref
    ) THEN
      RAISE EXCEPTION 'A transaction with reference number "%" has already been recorded for this loan.', v_clean_ref;
    END IF;
  END IF;

  -- Post Immutable Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'prepayment', current_date, p_principal_amount, -1, p_mode,
    v_clean_ref, 'Part Payment Principal Reduction', coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation (100% Principal split)
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, p_principal_amount, 0, 0, 0);

  -- Update loan application status to partially_paid if active
  IF v_loan.status = 'active' OR v_loan.status = 'disbursed' THEN
    UPDATE public.loan_applications SET status = 'partially_paid', updated_at = now() WHERE id = p_application_id;
  END IF;

  -- Audit Trail Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'part_payment_recorded', 'loan_transactions', v_txn_id::text, jsonb_build_object('principal_repaid', p_principal_amount, 'paymentMode', p_mode));

  -- Automatically regenerate versioned repayment schedule reflecting updated principal
  v_sched_res := public.rpc_generate_repayment_schedule(p_application_id, v_acting_user);

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Part payment of ₹' || p_principal_amount || ' applied to principal successfully.',
    'newScheduleVersion', v_sched_res->'version',
    'outstandingPrincipal', v_sched_res->'outstandingPrincipal',
    'transactionId', v_txn_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_record_part_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260910000008_phase9_rescheduling_hardening.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000008
-- Phase 9: Loan Rescheduling & Repayment Plan Change Hardening
-- ============================================================================

-- 1. Create Rescheduling Audit History Table
CREATE TABLE IF NOT EXISTS public.loan_rescheduling_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  previous_loan_amount numeric(14,2) NOT NULL,
  new_loan_amount numeric(14,2) NOT NULL,
  previous_roi numeric(6,3) NOT NULL,
  new_roi numeric(6,3) NOT NULL,
  previous_tenure_months integer NOT NULL,
  new_tenure_months integer NOT NULL,
  reason text NOT NULL,
  rescheduled_by uuid NOT NULL REFERENCES auth.users(id),
  rescheduled_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lrh_loan_idx ON public.loan_rescheduling_history(loan_application_id);

GRANT SELECT ON public.loan_rescheduling_history TO authenticated;
GRANT ALL ON public.loan_rescheduling_history TO service_role;

ALTER TABLE public.loan_rescheduling_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rescheduling history update block" ON public.loan_rescheduling_history;
DROP POLICY IF EXISTS "rescheduling history delete block" ON public.loan_rescheduling_history;

CREATE POLICY "rescheduling history update block"
  ON public.loan_rescheduling_history FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "rescheduling history delete block"
  ON public.loan_rescheduling_history FOR DELETE TO authenticated USING (false);


-- 2. Server-Authoritative Atomic Rescheduling RPC Procedure
CREATE OR REPLACE FUNCTION public.rpc_reschedule_loan(
  p_application_id uuid,
  p_user_id uuid,
  p_new_roi numeric,
  p_new_tenure_months integer,
  p_new_loan_amount numeric,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_new_roi numeric;
  v_new_tenure integer;
  v_new_amount numeric;
  v_clean_reason text;
  v_start_date date;
  v_new_maturity date;
  v_sched_res jsonb;
  v_hist_id uuid;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT (public.has_permission(v_acting_user, 'loan.edit') OR public.has_permission(v_acting_user, 'loan.approve')) THEN
    RAISE EXCEPTION 'You do not have permission to reschedule loans.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  -- Eligible State Guard
  IF v_loan.status NOT IN ('active', 'disbursed', 'partially_paid') THEN
    RAISE EXCEPTION 'Loan in status % is not eligible for rescheduling.', v_loan.status;
  END IF;

  v_clean_reason := nullif(trim(p_reason), '');
  IF v_clean_reason IS NULL THEN
    RAISE EXCEPTION 'Mandatory rescheduling reason is required.';
  END IF;

  -- Parameter Validation
  v_new_roi := round(coalesce(p_new_roi, v_loan.roi), 3);
  v_new_tenure := coalesce(p_new_tenure_months, v_loan.tenure_months);
  v_new_amount := round(coalesce(p_new_loan_amount, v_loan.loan_amount), 2);

  IF v_new_roi < 0 OR v_new_roi > 100 THEN
    RAISE EXCEPTION 'Rate of Interest (ROI) must be between 0 and 100%%.';
  END IF;

  IF v_new_tenure < 1 OR v_new_tenure > 120 THEN
    RAISE EXCEPTION 'Tenure must be between 1 and 120 months.';
  END IF;

  -- Collateral Value Ceiling Validation (Loan Amount <= Total Gold Value)
  IF v_new_amount > v_loan.total_gold_value THEN
    RAISE EXCEPTION 'New loan amount (₹%) cannot exceed total pledged gold value (₹%).', v_new_amount, v_loan.total_gold_value;
  END IF;

  v_start_date := coalesce(v_loan.disbursed_at::date, v_loan.created_at::date, current_date);
  v_new_maturity := (v_start_date + (v_new_tenure || ' months')::interval)::date;

  -- Record Permanent Immutable Rescheduling Audit History
  INSERT INTO public.loan_rescheduling_history (
    loan_application_id, previous_loan_amount, new_loan_amount,
    previous_roi, new_roi, previous_tenure_months, new_tenure_months,
    reason, rescheduled_by
  ) VALUES (
    p_application_id, v_loan.loan_amount, v_new_amount,
    v_loan.roi, v_new_roi, v_loan.tenure_months, v_new_tenure,
    v_clean_reason, v_acting_user
  ) RETURNING id INTO v_hist_id;

  -- Update Loan Application Header
  UPDATE public.loan_applications SET
    roi = v_new_roi,
    tenure_months = v_new_tenure,
    loan_amount = v_new_amount,
    maturity_date = v_new_maturity,
    updated_at = now()
  WHERE id = p_application_id;

  -- Update Loan Account Maturity Date
  UPDATE public.loan_accounts SET
    maturity_date = v_new_maturity,
    updated_at = now()
  WHERE loan_application_id = p_application_id;

  -- Record Audit Log Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, before_data, after_data)
  VALUES (
    v_acting_user, 'loan_rescheduled', 'loan_applications', p_application_id::text,
    jsonb_build_object('roi', v_loan.roi, 'tenure_months', v_loan.tenure_months, 'loan_amount', v_loan.loan_amount),
    jsonb_build_object('roi', v_new_roi, 'tenure_months', v_new_tenure, 'loan_amount', v_new_amount, 'reason', v_clean_reason, 'maturity_date', v_new_maturity)
  );

  -- Trigger Repayment Schedule Regeneration (creates Version N+1 with updated ROI/Tenure/Principal)
  v_sched_res := public.rpc_generate_repayment_schedule(p_application_id, v_acting_user);

  RETURN jsonb_build_object(
    'ok', true,
    'message', v_loan.loan_id || ' rescheduled successfully until ' || v_new_maturity || '.',
    'historyId', v_hist_id,
    'newScheduleVersion', v_sched_res->'version',
    'outstandingPrincipal', v_sched_res->'outstandingPrincipal',
    'maturityDate', v_new_maturity
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_reschedule_loan(uuid, uuid, numeric, integer, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_reschedule_loan(uuid, uuid, numeric, integer, numeric, text) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260910000009_phase10_part_release_hardening.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000009
-- Phase 10: Part Release of Pledged Gold Assets Hardening
-- ============================================================================

-- 1. Add Asset Release Status and Metadata Columns to loan_assets
ALTER TABLE public.loan_assets
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pledged',
  ADD COLUMN IF NOT EXISTS released_at timestamptz,
  ADD COLUMN IF NOT EXISTS released_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS release_reason text,
  ADD COLUMN IF NOT EXISTS release_reference text;

CREATE INDEX IF NOT EXISTS loan_assets_status_idx ON public.loan_assets(loan_application_id, status);


-- 2. Create Immutable Loan Asset Releases Snapshot Table
CREATE TABLE IF NOT EXISTS public.loan_asset_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES public.loan_assets(id),
  item_name text NOT NULL,
  other_ornament_name text,
  carat integer NOT NULL,
  quantity integer NOT NULL,
  gross_weight numeric(12,3) NOT NULL,
  stone_weight numeric(12,3) NOT NULL,
  net_weight numeric(12,3) NOT NULL,
  weight_22c numeric(12,3) NOT NULL,
  rate_per_gram numeric(12,2) NOT NULL,
  gold_value numeric(14,2) NOT NULL,
  release_date date NOT NULL DEFAULT current_date,
  released_by uuid NOT NULL REFERENCES auth.users(id),
  reason text,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lar_loan_idx ON public.loan_asset_releases(loan_application_id);
CREATE INDEX IF NOT EXISTS lar_asset_idx ON public.loan_asset_releases(asset_id);

GRANT SELECT ON public.loan_asset_releases TO authenticated;
GRANT ALL ON public.loan_asset_releases TO service_role;

ALTER TABLE public.loan_asset_releases ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "asset releases update block" ON public.loan_asset_releases;
DROP POLICY IF EXISTS "asset releases delete block" ON public.loan_asset_releases;

CREATE POLICY "asset releases update block"
  ON public.loan_asset_releases FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "asset releases delete block"
  ON public.loan_asset_releases FOR DELETE TO authenticated USING (false);


-- 3. Atomic Server-Authoritative Part Release RPC Procedure
CREATE OR REPLACE FUNCTION public.rpc_release_loan_assets(
  p_application_id uuid,
  p_asset_ids uuid[],
  p_user_id uuid,
  p_reason text,
  p_reference text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_asset public.loan_assets%ROWTYPE;
  v_principal_repaid numeric := 0;
  v_outstanding_principal numeric;
  v_rem_gold_val numeric := 0;
  v_rem_gross numeric := 0;
  v_rem_stone numeric := 0;
  v_rem_net numeric := 0;
  v_rem_22c numeric := 0;
  v_releasing_count integer := 0;
  v_remaining_count integer := 0;
  v_clean_reason text;
  v_clean_ref text;
  v_asset_id uuid;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'loan.edit') THEN
    RAISE EXCEPTION 'You do not have permission to release ornaments.';
  END IF;

  IF p_asset_ids IS NULL OR array_length(p_asset_ids, 1) = 0 THEN
    RAISE EXCEPTION 'At least one ornament must be selected for release.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('active', 'disbursed', 'partially_paid') THEN
    RAISE EXCEPTION 'Ornaments cannot be released for loans in status %.', v_loan.status;
  END IF;

  v_clean_reason := nullif(trim(p_reason), '');
  v_clean_ref := nullif(trim(p_reference), '');

  -- Validate and Lock Releasing Assets
  FOREACH v_asset_id IN ARRAY p_asset_ids LOOP
    SELECT * INTO v_asset FROM public.loan_assets
    WHERE id = v_asset_id AND loan_application_id = p_application_id FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ornament % does not belong to this loan application.', v_asset_id;
    END IF;

    IF v_asset.status = 'released' THEN
      RAISE EXCEPTION 'Ornament "%" (%) is already released.', v_asset.item_name, v_asset_id;
    END IF;
  END LOOP;

  -- Calculate Remaining Pledged Assets Count
  SELECT count(*) INTO v_remaining_count
  FROM public.loan_assets
  WHERE loan_application_id = p_application_id
    AND status = 'pledged'
    AND id != ALL(p_asset_ids);

  IF v_remaining_count = 0 THEN
    RAISE EXCEPTION 'All ornaments cannot be released. Foreclose the loan instead.';
  END IF;

  -- Calculate Current Outstanding Principal from Immutable Ledger
  SELECT coalesce(SUM(lta.principal), 0) INTO v_principal_repaid
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));

  -- Calculate Remaining Collateral Totals
  SELECT
    coalesce(SUM(amount), 0),
    coalesce(SUM(gross_weight), 0),
    coalesce(SUM(stone_weight), 0),
    coalesce(SUM(net_weight), 0),
    coalesce(SUM(weight_22c), 0)
  INTO
    v_rem_gold_val,
    v_rem_gross,
    v_rem_stone,
    v_rem_net,
    v_rem_22c
  FROM public.loan_assets
  WHERE loan_application_id = p_application_id
    AND status = 'pledged'
    AND id != ALL(p_asset_ids);

  -- Collateral Sufficiency Rule: Remaining Collateral Value >= Outstanding Principal
  IF v_outstanding_principal > round(v_rem_gold_val, 2) THEN
    RAISE EXCEPTION 'The ornaments left with us (₹%) would be worth less than the outstanding principal (₹%). Collect a part payment first.', v_rem_gold_val, v_outstanding_principal;
  END IF;

  -- Process Releases: Snapshot to loan_asset_releases and Update status to 'released'
  FOREACH v_asset_id IN ARRAY p_asset_ids LOOP
    SELECT * INTO v_asset FROM public.loan_assets WHERE id = v_asset_id;

    INSERT INTO public.loan_asset_releases (
      loan_application_id, asset_id, item_name, other_ornament_name, carat, quantity,
      gross_weight, stone_weight, net_weight, weight_22c, rate_per_gram, gold_value,
      released_by, reason, reference
    ) VALUES (
      p_application_id, v_asset.id, v_asset.item_name, v_asset.other_ornament_name, v_asset.carat, v_asset.quantity,
      v_asset.gross_weight, v_asset.stone_weight, v_asset.net_weight, v_asset.weight_22c, v_asset.rate_per_gram, v_asset.amount,
      v_acting_user, v_clean_reason, v_clean_ref
    );

    UPDATE public.loan_assets SET
      status = 'released',
      released_at = now(),
      released_by = v_acting_user,
      release_reason = v_clean_reason,
      release_reference = v_clean_ref
    WHERE id = v_asset_id;

    v_releasing_count := v_releasing_count + 1;
  END LOOP;

  -- Update Loan Application Collateral Header Totals
  UPDATE public.loan_applications SET
    total_gross_weight = round(v_rem_gross, 3),
    total_stone_weight = round(v_rem_stone, 3),
    total_net_weight = round(v_rem_net, 3),
    total_22c_weight = round(v_rem_22c, 3),
    total_gold_value = round(v_rem_gold_val, 2),
    ltv_percent = CASE WHEN v_rem_gold_val > 0 THEN round((v_outstanding_principal / v_rem_gold_val) * 100, 2) ELSE 0 END,
    updated_at = now()
  WHERE id = p_application_id;

  -- Record Permanent Audit Trail Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (
    v_acting_user, 'ornaments_released', 'loan_applications', p_application_id::text,
    jsonb_build_object('releasedAssetIds', p_asset_ids, 'releasedCount', v_releasing_count, 'remainingGoldValue', v_rem_gold_val, 'reason', v_clean_reason, 'reference', v_clean_ref)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', v_releasing_count || ' ornament(s) released successfully.',
    'releasedCount', v_releasing_count,
    'remainingGoldValue', v_rem_gold_val,
    'outstandingPrincipal', v_outstanding_principal
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_release_loan_assets(uuid, uuid[], uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_release_loan_assets(uuid, uuid[], uuid, text, text) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260910000010_phase11_foreclosure_hardening.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000010
-- Phase 11: Foreclosure & Loan Closure Hardening
-- ============================================================================

-- 1. Create Immutable Foreclosure History Table
CREATE TABLE IF NOT EXISTS public.loan_foreclosure_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  settlement_amount numeric(14,2) NOT NULL,
  principal_outstanding numeric(14,2) NOT NULL,
  interest_outstanding numeric(14,2) NOT NULL,
  fees_outstanding numeric(14,2) NOT NULL DEFAULT 0,
  penalties_outstanding numeric(14,2) NOT NULL DEFAULT 0,
  amount_paid numeric(14,2) NOT NULL,
  status text NOT NULL DEFAULT 'partial',
  finalized_at timestamptz,
  finalized_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lfh_loan_idx ON public.loan_foreclosure_history(loan_application_id);

GRANT SELECT ON public.loan_foreclosure_history TO authenticated;
GRANT ALL ON public.loan_foreclosure_history TO service_role;

ALTER TABLE public.loan_foreclosure_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "foreclosure history update block" ON public.loan_foreclosure_history;
DROP POLICY IF EXISTS "foreclosure history delete block" ON public.loan_foreclosure_history;

CREATE POLICY "foreclosure history update block"
  ON public.loan_foreclosure_history FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "foreclosure history delete block"
  ON public.loan_foreclosure_history FOR DELETE TO authenticated USING (false);


-- 2. Server-Authoritative Atomic Foreclosure Payment & Closure RPC Procedure
CREATE OR REPLACE FUNCTION public.rpc_record_foreclosure_payment(
  p_application_id uuid,
  p_user_id uuid,
  p_amount numeric,
  p_mode public.payment_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_principal_repaid numeric := 0;
  v_last_interest_date date;
  v_outstanding_principal numeric;
  v_accrual_from_date date;
  v_accrual_days integer;
  v_accrued_interest numeric;
  v_settlement_amount numeric;
  v_alloc_interest numeric := 0;
  v_alloc_principal numeric := 0;
  v_rem_settlement numeric;
  v_txn_id uuid;
  v_receipt_no text;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_clean_ref text;
  v_is_closed boolean := false;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'repayment.create') THEN
    RAISE EXCEPTION 'You do not have permission to record repayments or foreclosures.';
  END IF;

  -- Row Locking on Parent Loan Application
  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  -- Eligible Loan State Check
  IF v_loan.status NOT IN ('active', 'disbursed', 'partially_paid', 'pending_foreclosure') THEN
    RAISE EXCEPTION 'Loan in status % cannot accept foreclosure payments.', v_loan.status;
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Foreclosure payment amount must be positive.';
  END IF;

  -- Dynamic Server-Side Authoritative Balance Derivation
  SELECT coalesce(SUM(lta.principal), 0) INTO v_principal_repaid
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id;

  SELECT MAX(lt.txn_date) INTO v_last_interest_date
  FROM public.loan_transactions lt
  JOIN public.loan_transaction_allocations lta ON lta.transaction_id = lt.id
  WHERE lt.loan_application_id = p_application_id AND lta.interest > 0;

  v_outstanding_principal := GREATEST(0, round(v_loan.loan_amount - v_principal_repaid, 2));
  v_accrual_from_date := coalesce(v_last_interest_date, v_loan.disbursed_at::date, v_loan.created_at::date);
  v_accrual_days := GREATEST(0, current_date - v_accrual_from_date);
  v_accrued_interest := round((v_outstanding_principal * v_loan.roi * v_accrual_days) / 36500.0, 2);
  v_settlement_amount := round(v_outstanding_principal + v_accrued_interest, 2);

  -- Over-payment Guard: Payment cannot exceed current total settlement required
  IF p_amount > v_settlement_amount THEN
    RAISE EXCEPTION 'Payment amount (₹%) cannot exceed total foreclosure settlement required (₹%).', p_amount, v_settlement_amount;
  END IF;

  v_clean_ref := nullif(trim(p_reference), '');

  -- Cash Denomination & Reference Idempotency Check
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations are mandatory for cash foreclosure payment.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != p_amount THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match payment amount (₹%).', v_denom_sum, p_amount;
    END IF;
  ELSE
    IF v_clean_ref IS NULL THEN
      RAISE EXCEPTION 'Transaction reference / UTR number is mandatory for bank transfer foreclosure payment.';
    END IF;
    -- Idempotency Check
    IF EXISTS (
      SELECT 1 FROM public.loan_transactions
      WHERE loan_application_id = p_application_id AND reference = v_clean_ref
    ) THEN
      RAISE EXCEPTION 'A transaction with reference number "%" has already been recorded for this loan.', v_clean_ref;
    END IF;
  END IF;

  -- Payment Allocation Priority: 1) Interest accrued, 2) Principal
  v_alloc_interest := LEAST(p_amount, v_accrued_interest);
  v_alloc_principal := round(p_amount - v_alloc_interest, 2);

  v_receipt_no := public.generate_receipt_number();

  -- Post Immutable Ledger Entry
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'foreclosure', current_date, p_amount, -1, p_mode,
    coalesce(v_clean_ref, v_receipt_no), 'Foreclosure Payment - ' || v_receipt_no, coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  -- Post Allocation
  INSERT INTO public.loan_transaction_allocations (transaction_id, principal, interest, fees, penalty)
  VALUES (v_txn_id, v_alloc_principal, v_alloc_interest, 0, 0);

  v_rem_settlement := round(v_settlement_amount - p_amount, 2);

  IF v_rem_settlement = 0 THEN
    v_is_closed := true;

    -- Update Loan Header to Closed / Foreclosed
    UPDATE public.loan_applications SET
      status = 'closed',
      updated_at = now()
    WHERE id = p_application_id;

    -- Update Loan Account
    UPDATE public.loan_accounts SET
      status = 'closed',
      closed_at = now(),
      updated_at = now()
    WHERE loan_application_id = p_application_id;

    -- Insert Completed Foreclosure History Record
    INSERT INTO public.loan_foreclosure_history (
      loan_application_id, settlement_amount, principal_outstanding, interest_outstanding,
      amount_paid, status, finalized_at, finalized_by
    ) VALUES (
      p_application_id, v_settlement_amount, v_outstanding_principal, v_accrued_interest,
      p_amount, 'completed', now(), v_acting_user
    );

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'loan_closed', 'loan_applications', p_application_id::text, jsonb_build_object('settlementAmount', v_settlement_amount, 'receiptNumber', v_receipt_no));
  ELSE
    -- Partial Foreclosure Payment: Loan remains active/partially_paid
    UPDATE public.loan_applications SET
      status = 'partially_paid',
      updated_at = now()
    WHERE id = p_application_id;

    INSERT INTO public.loan_foreclosure_history (
      loan_application_id, settlement_amount, principal_outstanding, interest_outstanding,
      amount_paid, status
    ) VALUES (
      p_application_id, v_settlement_amount, v_outstanding_principal, v_accrued_interest,
      p_amount, 'partial'
    );

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'foreclosure_partial_payment', 'loan_transactions', v_txn_id::text, jsonb_build_object('amountPaid', p_amount, 'remainingSettlement', v_rem_settlement));
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'message', CASE WHEN v_is_closed THEN v_loan.loan_id || ' settled and closed successfully.' ELSE 'Partial foreclosure payment of ₹' || p_amount || ' recorded. Remaining: ₹' || v_rem_settlement END,
    'receiptNumber', v_receipt_no,
    'transactionId', v_txn_id,
    'isClosed', v_is_closed,
    'remainingSettlement', v_rem_settlement
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_record_foreclosure_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_record_foreclosure_payment(uuid, uuid, numeric, public.payment_mode, text, jsonb) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260910000011_phase12_renewal_hardening.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260910000011
-- Phase 12: Loan Renewal Workflow Hardening
-- ============================================================================

-- 1. Hardened RLS Block Policies on loan_renewals Table
DROP POLICY IF EXISTS "renewals update block" ON public.loan_renewals;
DROP POLICY IF EXISTS "renewals delete block" ON public.loan_renewals;

CREATE POLICY "renewals update block"
  ON public.loan_renewals FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

CREATE POLICY "renewals delete block"
  ON public.loan_renewals FOR DELETE TO authenticated USING (false);


-- 2. Server-Authoritative Loan Renewal Initiation RPC
CREATE OR REPLACE FUNCTION public.rpc_initiate_loan_renewal(
  p_old_application_id uuid,
  p_user_id uuid,
  p_new_tenure_months integer,
  p_new_roi numeric,
  p_reason text,
  p_reference text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_old_loan public.loan_applications%ROWTYPE;
  v_new_application_id uuid;
  v_new_loan_id text;
  v_new_packet_no text;
  v_new_tenure integer;
  v_new_roi numeric;
  v_clean_reason text;
  v_clean_ref text;
  v_bank public.loan_bank_details%ROWTYPE;
  v_asset public.loan_assets%ROWTYPE;
  v_idx integer := 1;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT (public.has_permission(v_acting_user, 'loan.create') OR public.has_permission(v_acting_user, 'loan.edit')) THEN
    RAISE EXCEPTION 'You do not have permission to initiate loan renewals.';
  END IF;

  -- Row Locking on Parent Old Loan Application
  SELECT * INTO v_old_loan FROM public.loan_applications WHERE id = p_old_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Original loan application not found.';
  END IF;

  -- Eligible Old Loan Status Guard
  IF v_old_loan.status NOT IN ('active', 'disbursed', 'partially_paid') THEN
    RAISE EXCEPTION 'Loan in status % is not eligible for renewal.', v_old_loan.status;
  END IF;

  -- Check for existing renewal relationship (Prevent Duplicate Renewals)
  IF EXISTS (
    SELECT 1 FROM public.loan_renewals
    WHERE old_loan_application_id = p_old_application_id
  ) THEN
    RAISE EXCEPTION 'Loan % has already been renewed.', v_old_loan.loan_id;
  END IF;

  v_clean_reason := nullif(trim(p_reason), '');
  v_clean_ref := nullif(trim(p_reference), '');

  v_new_tenure := coalesce(p_new_tenure_months, v_old_loan.tenure_months);
  v_new_roi := coalesce(p_new_roi, v_old_loan.roi);

  -- Generate DB-Safe Sequential Loan ID and Packet Number
  v_new_loan_id := public.next_loan_id();
  v_new_packet_no := public.next_packet_number();

  -- Prevent Self-Renewal Collision
  IF v_new_loan_id = v_old_loan.loan_id THEN
    RAISE EXCEPTION 'Generated new Loan ID cannot match original Loan ID.';
  END IF;

  -- Create Fresh Loan Application (Status: submitted for approval workflow)
  INSERT INTO public.loan_applications (
    loan_id, packet_number, customer_id, branch_id, case_type, status,
    loan_amount, tenure_months, roi, interest_frequency, disbursal_mode,
    total_gross_weight, total_stone_weight, total_net_weight, total_22c_weight,
    total_gold_value, ltv_percent, total_charges, net_disbursement,
    gold_rate_per_gram, sales_person_id, submitted_at, remarks
  ) VALUES (
    v_new_loan_id, v_new_packet_no, v_old_loan.customer_id, v_old_loan.branch_id, 'topup'::public.loan_case_type, 'submitted'::public.loan_status,
    v_old_loan.loan_amount, v_new_tenure, v_new_roi, v_old_loan.interest_frequency, v_old_loan.disbursal_mode,
    v_old_loan.total_gross_weight, v_old_loan.total_stone_weight, v_old_loan.total_net_weight, v_old_loan.total_22c_weight,
    v_old_loan.total_gold_value, v_old_loan.ltv_percent, v_old_loan.total_charges, v_old_loan.net_disbursement,
    v_old_loan.gold_rate_per_gram, v_acting_user, now(),
    coalesce(v_clean_reason, 'Renewal of Loan ' || v_old_loan.loan_id)
  ) RETURNING id INTO v_new_application_id;

  -- Clone Active Pledged Assets (excluding released assets) to New Loan
  v_idx := 1;
  FOR v_asset IN
    SELECT * FROM public.loan_assets
    WHERE loan_application_id = p_old_application_id AND status = 'pledged'
    ORDER BY sr_no
  LOOP
    INSERT INTO public.loan_assets (
      loan_application_id, sr_no, item_name, other_ornament_name, carat, quantity,
      rate_per_gram, gross_weight, stone_weight, net_weight, weight_22c, amount, status
    ) VALUES (
      v_new_application_id, v_idx, v_asset.item_name, v_asset.other_ornament_name, v_asset.carat, v_asset.quantity,
      v_asset.rate_per_gram, v_asset.gross_weight, v_asset.stone_weight, v_asset.net_weight, v_asset.weight_22c, v_asset.amount, 'pledged'
    );
    v_idx := v_idx + 1;
  END LOOP;

  -- Clone Bank Details to New Loan if recorded
  SELECT * INTO v_bank FROM public.loan_bank_details WHERE loan_application_id = p_old_application_id;
  IF FOUND THEN
    INSERT INTO public.loan_bank_details (
      loan_application_id, bank_id, bank_name, ifsc_code, branch_name, account_number, account_holder_name
    ) VALUES (
      v_new_application_id, v_bank.bank_id, v_bank.bank_name, v_bank.ifsc_code, v_bank.branch_name, v_bank.account_number, v_bank.account_holder_name
    );
  END IF;

  -- Record Permanent Renewal Lineage Relationship
  INSERT INTO public.loan_renewals (
    old_loan_application_id, new_loan_application_id, renewed_by, reason, reference
  ) VALUES (
    p_old_application_id, v_new_application_id, v_acting_user, v_clean_reason, v_clean_ref
  );

  -- Permanent Audit Log Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, before_data, after_data)
  VALUES (
    v_acting_user, 'loan_renewal_initiated', 'loan_applications', v_new_application_id::text,
    jsonb_build_object('old_loan_id', v_old_loan.loan_id, 'old_application_id', p_old_application_id),
    jsonb_build_object('new_loan_id', v_new_loan_id, 'new_application_id', v_new_application_id, 'status', 'submitted')
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Renewal initiated successfully. New Loan Application ' || v_new_loan_id || ' submitted for approval.',
    'newApplicationId', v_new_application_id,
    'newLoanId', v_new_loan_id,
    'oldLoanId', v_old_loan.loan_id,
    'status', 'submitted'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_initiate_loan_renewal(uuid, uuid, integer, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_initiate_loan_renewal(uuid, uuid, integer, numeric, text, text) TO authenticated, service_role;


-- 3. Update rpc_disburse_loan to Mark Old Loan as 'renewed' upon Disbursement
CREATE OR REPLACE FUNCTION public.rpc_disburse_loan(
  p_application_id uuid,
  p_disburser_id uuid,
  p_mode public.disbursal_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_account_id uuid;
  v_schedule_id uuid;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_monthly_interest numeric;
  v_due_date date;
  v_i integer;
  v_old_loan_id uuid;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_disburser_id);

  IF NOT public.has_permission(v_acting_user, 'loan.disburse') THEN
    RAISE EXCEPTION 'You do not have permission to disburse loans.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('approved', 'pending_disbursal') THEN
    RAISE EXCEPTION 'Only approved loans can be disbursed.';
  END IF;

  -- Validate Cash Denomination vs Net Disbursement
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations details are mandatory for cash disbursement.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != v_loan.net_disbursement THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match net disbursement amount (₹%).', v_denom_sum, v_loan.net_disbursement;
    END IF;
  ELSE
    IF p_reference IS NULL OR trim(p_reference) = '' THEN
      RAISE EXCEPTION 'Transaction reference/UTR number is mandatory for non-cash disbursement.';
    END IF;
  END IF;

  -- Update New Loan Application Status to 'disbursed'
  UPDATE public.loan_applications SET
    status = 'disbursed',
    disbursed_at = now(),
    maturity_date = (current_date + (v_loan.tenure_months || ' months')::interval)::date,
    updated_at = now()
  WHERE id = p_application_id;

  -- Upsert Loan Account
  INSERT INTO public.loan_accounts (
    loan_application_id, loan_id, disbursed_amount, disbursement_date, maturity_date, emi_amount, status
  ) VALUES (
    p_application_id, v_loan.loan_id, v_loan.loan_amount, current_date,
    (current_date + (v_loan.tenure_months || ' months')::interval)::date,
    round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2), 'active'
  ) ON CONFLICT (loan_application_id) DO UPDATE SET
    disbursed_amount = EXCLUDED.disbursed_amount,
    disbursement_date = EXCLUDED.disbursement_date,
    maturity_date = EXCLUDED.maturity_date,
    status = 'active',
    updated_at = now()
  RETURNING id INTO v_account_id;

  -- Create Repayment Schedule Header Version 1
  INSERT INTO public.repayment_schedules (
    loan_application_id, version, is_current, start_date, interval_days, generated_by
  ) VALUES (
    p_application_id, 1, true, current_date, 30, v_acting_user
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments (30-day intervals, Interest-only + Bullet Principal)
  v_monthly_interest := round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2);
  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := current_date + (30 * v_i);
    INSERT INTO public.repayment_schedule_items (
      schedule_id, installment_no, due_date, principal, interest, fees, total_due, closing_principal, status
    ) VALUES (
      v_schedule_id, v_i, v_due_date,
      CASE WHEN v_i = v_loan.tenure_months THEN v_loan.loan_amount ELSE 0 END,
      v_monthly_interest, 0,
      (CASE WHEN v_i = v_loan.tenure_months THEN v_loan.loan_amount ELSE 0 END) + v_monthly_interest,
      v_loan.loan_amount, 'pending'
    );
  END LOOP;

  -- Ledger Posting for New Loan Disbursement
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'disbursement', current_date, v_loan.net_disbursement, 1,
    CASE WHEN p_mode = 'cash' THEN 'cash'::public.payment_mode ELSE 'bank_transfer'::public.payment_mode END,
    nullif(trim(p_reference),''), 'Loan Disbursement', coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  INSERT INTO public.loan_disbursements (
    loan_application_id, disbursed_amount, disbursal_mode, reference, cash_denominations, disbursed_by
  ) VALUES (
    p_application_id, v_loan.net_disbursement, p_mode, nullif(trim(p_reference),''), coalesce(p_denominations, '[]'::jsonb), v_acting_user
  );

  -- If this disbursement belongs to a renewed loan, update old loan status to 'renewed'
  SELECT old_loan_application_id INTO v_old_loan_id
  FROM public.loan_renewals
  WHERE new_loan_application_id = p_application_id;

  IF v_old_loan_id IS NOT NULL THEN
    UPDATE public.loan_applications SET status = 'renewed', updated_at = now() WHERE id = v_old_loan_id;
    UPDATE public.loan_accounts SET status = 'renewed', updated_at = now() WHERE loan_application_id = v_old_loan_id;
    
    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'old_loan_renewed_on_disbursement', 'loan_applications', v_old_loan_id::text, jsonb_build_object('new_application_id', p_application_id));
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'loan_disbursed', 'loan_applications', p_application_id::text, jsonb_build_object('net_disbursement', v_loan.net_disbursement, 'mode', p_mode));

  RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' disbursed successfully.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) TO authenticated, service_role;


-- ============================================================================
-- MIGRATION FILE: 20260911000001_phase123_renewal_implementation.sql
-- ============================================================================

-- ============================================================================
-- Fuji Gold Loan Management System — Migration 20260911000001
-- Phase 12.3: Loan Renewal Workflow Implementation
-- ============================================================================

-- 1. Schema Extensions for Loan Renewals Table
ALTER TABLE public.loan_renewals
  ADD COLUMN IF NOT EXISTS renewal_type text NOT NULL DEFAULT 'renewal_against_existing_collateral',
  ADD COLUMN IF NOT EXISTS npa_approval_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS credit_decision text NULL,
  ADD COLUMN IF NOT EXISTS credit_decision_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS credit_decision_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS rejection_remarks text NULL;

ALTER TABLE public.loan_renewals
  ADD CONSTRAINT check_renewal_type CHECK (renewal_type IN ('additional_loan', 'renewal_against_existing_collateral')),
  ADD CONSTRAINT check_credit_decision CHECK (credit_decision IS NULL OR credit_decision IN ('accepted', 'rejected', 'conditional_accept'));


-- 2. Loan Renewal Conditions Table
CREATE TABLE IF NOT EXISTS public.loan_renewal_conditions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  renewal_id uuid NOT NULL REFERENCES public.loan_renewals(id) ON DELETE CASCADE,
  new_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  old_application_id uuid NOT NULL REFERENCES public.loan_applications(id) ON DELETE CASCADE,
  condition_text text NOT NULL,
  previous_due_amount numeric NOT NULL CHECK (previous_due_amount >= 0),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'fulfilled', 'expired')),
  approved_by uuid NOT NULL REFERENCES auth.users(id),
  fulfilled_by uuid NULL REFERENCES auth.users(id),
  fulfilled_at timestamptz NULL,
  payment_txn_id uuid NULL REFERENCES public.loan_transactions(id),
  remarks text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_renewal_conditions_new_app_idx ON public.loan_renewal_conditions(new_application_id);
CREATE INDEX IF NOT EXISTS loan_renewal_conditions_old_app_idx ON public.loan_renewal_conditions(old_application_id);

GRANT SELECT, INSERT, UPDATE ON public.loan_renewal_conditions TO authenticated;
GRANT ALL ON public.loan_renewal_conditions TO service_role;
ALTER TABLE public.loan_renewal_conditions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read renewal conditions" ON public.loan_renewal_conditions;
CREATE POLICY "read renewal conditions" ON public.loan_renewal_conditions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "renewal conditions update block" ON public.loan_renewal_conditions;
CREATE POLICY "renewal conditions update block" ON public.loan_renewal_conditions FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "renewal conditions delete block" ON public.loan_renewal_conditions;
CREATE POLICY "renewal conditions delete block" ON public.loan_renewal_conditions FOR DELETE TO authenticated USING (false);


-- 3. Loan Asset Transfers Table (Immutable Collateral Lineage)
CREATE TABLE IF NOT EXISTS public.loan_asset_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_application_id uuid NOT NULL REFERENCES public.loan_applications(id),
  destination_application_id uuid NOT NULL REFERENCES public.loan_applications(id),
  source_asset_id uuid NOT NULL REFERENCES public.loan_assets(id),
  destination_asset_id uuid NOT NULL REFERENCES public.loan_assets(id),
  transferred_by uuid NOT NULL REFERENCES auth.users(id),
  transfer_reason text NOT NULL DEFAULT 'RENEWAL_TRANSFER',
  old_asset_status text NOT NULL DEFAULT 'transferred_to_renewal',
  new_asset_status text NOT NULL DEFAULT 'pledged',
  valuation_snapshot jsonb NOT NULL,
  asset_details_snapshot jsonb NOT NULL,
  transferred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loan_asset_transfers_src_idx ON public.loan_asset_transfers(source_application_id);
CREATE INDEX IF NOT EXISTS loan_asset_transfers_dst_idx ON public.loan_asset_transfers(destination_application_id);
CREATE UNIQUE INDEX IF NOT EXISTS loan_asset_transfers_src_asset_idx ON public.loan_asset_transfers(source_asset_id);

GRANT SELECT ON public.loan_asset_transfers TO authenticated;
GRANT ALL ON public.loan_asset_transfers TO service_role;
ALTER TABLE public.loan_asset_transfers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read asset transfers" ON public.loan_asset_transfers;
CREATE POLICY "read asset transfers" ON public.loan_asset_transfers FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "asset transfers insert block" ON public.loan_asset_transfers;
CREATE POLICY "asset transfers insert block" ON public.loan_asset_transfers FOR INSERT TO authenticated WITH CHECK (false);

DROP POLICY IF EXISTS "asset transfers update block" ON public.loan_asset_transfers;
CREATE POLICY "asset transfers update block" ON public.loan_asset_transfers FOR UPDATE TO authenticated USING (false) WITH CHECK (false);

DROP POLICY IF EXISTS "asset transfers delete block" ON public.loan_asset_transfers;
CREATE POLICY "asset transfers delete block" ON public.loan_asset_transfers FOR DELETE TO authenticated USING (false);


-- 4. Server-Authoritative Loan Renewal Initiation RPC (v2)
-- Note: Does NOT transfer collateral during initiation!
CREATE OR REPLACE FUNCTION public.rpc_initiate_loan_renewal_v2(
  p_old_application_id uuid,
  p_user_id uuid,
  p_renewal_type text,
  p_new_tenure_months integer,
  p_new_roi numeric,
  p_reason text,
  p_reference text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_old_loan public.loan_applications%ROWTYPE;
  v_new_application_id uuid;
  v_new_loan_id text;
  v_new_packet_no text;
  v_new_tenure integer;
  v_new_roi numeric;
  v_clean_reason text;
  v_clean_ref text;
  v_renewal_type text;
  v_bank public.loan_bank_details%ROWTYPE;
  v_asset public.loan_assets%ROWTYPE;
  v_renewal_charge_rate numeric := 0.0025; -- 0.25% default renewal rate
  v_renewal_charge_amount numeric := 0;
  v_gst_amount numeric := 0;
  v_total_charges numeric := 0;
  v_net_disbursement numeric := 0;
  v_npa_required boolean := false;
  v_old_loan_rec RECORD;
  v_old_pos jsonb;
  v_interest_due numeric := 0;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_user_id);

  -- RBAC Permission Check
  IF NOT (public.has_permission(v_acting_user, 'loan.create') OR public.has_permission(v_acting_user, 'loan.edit')) THEN
    RAISE EXCEPTION 'You do not have permission to initiate loan renewals.';
  END IF;

  v_renewal_type := coalesce(nullif(trim(p_renewal_type), ''), 'renewal_against_existing_collateral');
  IF v_renewal_type NOT IN ('additional_loan', 'renewal_against_existing_collateral') THEN
    RAISE EXCEPTION 'Invalid renewal type: %', v_renewal_type;
  END IF;

  -- Row Locking on Parent Old Loan Application
  SELECT * INTO v_old_loan FROM public.loan_applications WHERE id = p_old_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Original loan application not found.';
  END IF;

  -- Eligible Old Loan Status Guard
  IF v_old_loan.status NOT IN ('active', 'disbursed', 'partially_paid') THEN
    RAISE EXCEPTION 'Loan in status % is not eligible for renewal.', v_old_loan.status;
  END IF;

  -- Prevent duplicate active renewal initiation for same source loan
  IF v_renewal_type = 'renewal_against_existing_collateral' AND EXISTS (
    SELECT 1 FROM public.loan_renewals r
    JOIN public.loan_applications a ON a.id = r.new_loan_application_id
    WHERE r.old_loan_application_id = p_old_application_id
      AND a.status NOT IN ('rejected', 'cancelled')
  ) THEN
    RAISE EXCEPTION 'An active renewal process already exists for Loan %.', v_old_loan.loan_id;
  END IF;

  v_clean_reason := nullif(trim(p_reason), '');
  v_clean_ref := nullif(trim(p_reference), '');

  v_new_tenure := coalesce(p_new_tenure_months, v_old_loan.tenure_months);
  v_new_roi := coalesce(p_new_roi, v_old_loan.roi);

  -- Read configured Renewal Charge rate from charge_master if present
  SELECT coalesce(value_numeric, 0.25) / 100.0 INTO v_renewal_charge_rate
  FROM public.charge_master
  WHERE name ILIKE '%renewal%' AND is_active = true
  LIMIT 1;

  IF v_renewal_type = 'renewal_against_existing_collateral' THEN
    -- Renewal Charge applies; Processing Fee is ₹0
    v_renewal_charge_amount := round(v_old_loan.loan_amount * v_renewal_charge_rate, 2);
    v_gst_amount := round(v_renewal_charge_amount * 0.18, 2);
    v_total_charges := v_renewal_charge_amount + v_gst_amount;
    v_net_disbursement := v_old_loan.loan_amount - v_total_charges;
  ELSE
    -- Additional Loan: Standard charges apply
    v_total_charges := v_old_loan.total_charges;
    v_net_disbursement := v_old_loan.net_disbursement;
  END IF;

  -- Evaluate NPA + Previous Due Approval Requirement across customer's loans
  FOR v_old_loan_rec IN
    SELECT id, status FROM public.loan_applications
    WHERE customer_id = v_old_loan.customer_id AND status IN ('active', 'disbursed', 'partially_paid')
  LOOP
    v_old_pos := public.get_loan_balance_position(v_old_loan_rec.id);
    v_interest_due := coalesce((v_old_pos->>'interestAccrued')::numeric, 0) + coalesce((v_old_pos->>'interestOutstanding')::numeric, 0);
    -- Check if NPA or has overdue interest
    IF v_old_loan_rec.status = 'npa' OR (v_interest_due > 0 AND v_old_loan_rec.status IN ('partially_paid', 'active')) THEN
      v_npa_required := true;
    END IF;
  END LOOP;

  -- Generate DB-Safe Sequential Loan ID and Packet Number
  v_new_loan_id := public.next_loan_id();
  v_new_packet_no := public.next_packet_number();

  -- Create Fresh Loan Application (Status: submitted)
  INSERT INTO public.loan_applications (
    loan_id, packet_number, customer_id, branch_id, case_type, status,
    loan_amount, tenure_months, roi, interest_frequency, disbursal_mode,
    total_gross_weight, total_stone_weight, total_net_weight, total_22c_weight,
    total_gold_value, ltv_percent, total_charges, net_disbursement,
    gold_rate_per_gram, sales_person_id, submitted_at, remarks
  ) VALUES (
    v_new_loan_id, v_new_packet_no, v_old_loan.customer_id, v_old_loan.branch_id,
    CASE WHEN v_renewal_type = 'renewal_against_existing_collateral' THEN 'topup'::public.loan_case_type ELSE 'new'::public.loan_case_type END,
    'submitted'::public.loan_status,
    v_old_loan.loan_amount, v_new_tenure, v_new_roi, v_old_loan.interest_frequency, v_old_loan.disbursal_mode,
    v_old_loan.total_gross_weight, v_old_loan.total_stone_weight, v_old_loan.total_net_weight, v_old_loan.total_22c_weight,
    v_old_loan.total_gold_value, v_old_loan.ltv_percent, v_total_charges, v_net_disbursement,
    v_old_loan.gold_rate_per_gram, v_acting_user, now(),
    coalesce(v_clean_reason, 'Renewal Application ' || v_new_loan_id || ' (' || v_renewal_type || ')')
  ) RETURNING id INTO v_new_application_id;

  -- Clone Bank Details
  SELECT * INTO v_bank FROM public.loan_bank_details WHERE loan_application_id = p_old_application_id;
  IF FOUND THEN
    INSERT INTO public.loan_bank_details (
      loan_application_id, bank_id, bank_name, ifsc_code, branch_name, account_number, account_holder_name
    ) VALUES (
      v_new_application_id, v_bank.bank_id, v_bank.bank_name, v_bank.ifsc_code, v_bank.branch_name, v_bank.account_number, v_bank.account_holder_name
    );
  END IF;

  -- Record Renewal Lineage (Note: Collateral is NOT transferred yet!)
  INSERT INTO public.loan_renewals (
    old_loan_application_id, new_loan_application_id, renewed_by, reason, reference,
    renewal_type, npa_approval_required
  ) VALUES (
    p_old_application_id, v_new_application_id, v_acting_user, v_clean_reason, v_clean_ref,
    v_renewal_type, v_npa_required
  );

  -- Record Persisted Renewal Charges
  IF v_renewal_type = 'renewal_against_existing_collateral' THEN
    INSERT INTO public.loan_charges (
      loan_application_id, charge_type, amount, gst_amount, total_amount, created_by
    ) VALUES (
      v_new_application_id, 'Renewal Charges', v_renewal_charge_amount, v_gst_amount, v_total_charges, v_acting_user
    );
  END IF;

  -- Audit Log Entry
  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, before_data, after_data)
  VALUES (
    v_acting_user, 'loan_renewal_initiated_v2', 'loan_applications', v_new_application_id::text,
    jsonb_build_object('old_loan_id', v_old_loan.loan_id, 'old_application_id', p_old_application_id, 'renewal_type', v_renewal_type),
    jsonb_build_object('new_loan_id', v_new_loan_id, 'new_application_id', v_new_application_id, 'status', 'submitted', 'npa_approval_required', v_npa_required)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'message', 'Renewal application ' || v_new_loan_id || ' initiated successfully.',
    'newApplicationId', v_new_application_id,
    'newLoanId', v_new_loan_id,
    'oldLoanId', v_old_loan.loan_id,
    'renewalType', v_renewal_type,
    'npaApprovalRequired', v_npa_required,
    'status', 'submitted'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_initiate_loan_renewal_v2(uuid, uuid, text, integer, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_initiate_loan_renewal_v2(uuid, uuid, text, integer, numeric, text, text) TO authenticated, service_role;


-- 5. Server-Authoritative Credit Manager Renewal Approval RPC
CREATE OR REPLACE FUNCTION public.rpc_evaluate_renewal_approval(
  p_new_application_id uuid,
  p_approver_id uuid,
  p_decision text, -- 'accepted', 'rejected', 'conditional_accept'
  p_condition_text text,
  p_due_date date,
  p_remarks text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_renewal public.loan_renewals%ROWTYPE;
  v_new_loan public.loan_applications%ROWTYPE;
  v_old_pos jsonb;
  v_due_amount numeric := 0;
  v_decision text;
  v_cond_id uuid;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_approver_id);

  -- RBAC Permission Check
  IF NOT public.has_permission(v_acting_user, 'loan.approve') THEN
    RAISE EXCEPTION 'You do not have permission to evaluate credit approval.';
  END IF;

  v_decision := lower(trim(p_decision));
  IF v_decision NOT IN ('accepted', 'rejected', 'conditional_accept') THEN
    RAISE EXCEPTION 'Invalid approval decision: %', p_decision;
  END IF;

  SELECT * INTO v_renewal FROM public.loan_renewals WHERE new_loan_application_id = p_new_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Renewal record not found for application %', p_new_application_id;
  END IF;

  SELECT * INTO v_new_loan FROM public.loan_applications WHERE id = p_new_application_id FOR UPDATE;
  IF v_new_loan.status NOT IN ('submitted', 'under_review') THEN
    RAISE EXCEPTION 'Loan in status % cannot be approved/rejected.', v_new_loan.status;
  END IF;

  IF v_decision = 'rejected' THEN
    IF p_remarks IS NULL OR trim(p_remarks) = '' THEN
      RAISE EXCEPTION 'Rejection remarks are mandatory when rejecting a renewal.';
    END IF;

    UPDATE public.loan_applications SET status = 'rejected', updated_at = now() WHERE id = p_new_application_id;
    UPDATE public.loan_renewals SET
      credit_decision = 'rejected', credit_decision_by = v_acting_user, credit_decision_at = now(), rejection_remarks = trim(p_remarks)
    WHERE id = v_renewal.id;

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'renewal_rejected', 'loan_applications', p_new_application_id::text, jsonb_build_object('remarks', p_remarks));

    RETURN jsonb_build_object('ok', true, 'status', 'rejected', 'message', 'Renewal application rejected.');
  
  ELSIF v_decision = 'accepted' THEN
    UPDATE public.loan_applications SET status = 'approved', updated_at = now() WHERE id = p_new_application_id;
    UPDATE public.loan_renewals SET
      credit_decision = 'accepted', credit_decision_by = v_acting_user, credit_decision_at = now()
    WHERE id = v_renewal.id;

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'renewal_accepted', 'loan_applications', p_new_application_id::text, jsonb_build_object('decision', 'accepted'));

    RETURN jsonb_build_object('ok', true, 'status', 'approved', 'message', 'Renewal application accepted and approved.');

  ELSIF v_decision = 'conditional_accept' THEN
    IF p_condition_text IS NULL OR trim(p_condition_text) = '' THEN
      RAISE EXCEPTION 'Condition text is mandatory for conditional acceptance.';
    END IF;
    IF p_due_date IS NULL OR p_due_date < current_date THEN
      RAISE EXCEPTION 'Valid future due date is mandatory for conditional acceptance.';
    END IF;

    -- Derive server-authoritative previous due amount from old loan ledger position
    v_old_pos := public.get_loan_balance_position(v_renewal.old_loan_application_id);
    v_due_amount := coalesce((v_old_pos->>'interestAccrued')::numeric, 0) + coalesce((v_old_pos->>'interestOutstanding')::numeric, 0);

    INSERT INTO public.loan_renewal_conditions (
      renewal_id, new_application_id, old_application_id, condition_text, previous_due_amount, due_date, status, approved_by, remarks
    ) VALUES (
      v_renewal.id, p_new_application_id, v_renewal.old_loan_application_id, trim(p_condition_text), v_due_amount, p_due_date, 'pending', v_acting_user, trim(p_remarks)
    ) RETURNING id INTO v_cond_id;

    UPDATE public.loan_applications SET status = 'pending_condition'::public.loan_status, updated_at = now() WHERE id = p_new_application_id;
    UPDATE public.loan_renewals SET
      credit_decision = 'conditional_accept', credit_decision_by = v_acting_user, credit_decision_at = now()
    WHERE id = v_renewal.id;

    INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
    VALUES (v_acting_user, 'renewal_conditionally_accepted', 'loan_applications', p_new_application_id::text,
      jsonb_build_object('condition_id', v_cond_id, 'previous_due_amount', v_due_amount, 'due_date', p_due_date));

    RETURN jsonb_build_object(
      'ok', true,
      'status', 'pending_condition',
      'conditionId', v_cond_id,
      'previousDueAmount', v_due_amount,
      'message', 'Renewal conditionally accepted. Pending customer payment of ₹' || v_due_amount || '.'
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_evaluate_renewal_approval(uuid, uuid, text, text, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_evaluate_renewal_approval(uuid, uuid, text, text, date, text) TO authenticated, service_role;


-- 6. Server-Authoritative Renewal Condition Fulfillment RPC
CREATE OR REPLACE FUNCTION public.rpc_fulfill_renewal_condition(
  p_condition_id uuid,
  p_user_id uuid,
  p_payment_txn_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_cond public.loan_renewal_conditions%ROWTYPE;
  v_txn public.loan_transactions%ROWTYPE;
  v_old_pos jsonb;
  v_remaining_interest numeric := 0;
BEGIN
  v_acting_user := public.validate_user_identity(p_user_id);

  SELECT * INTO v_cond FROM public.loan_renewal_conditions WHERE id = p_condition_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Renewal condition record not found.';
  END IF;

  IF v_cond.status = 'fulfilled' THEN
    RETURN jsonb_build_object('ok', true, 'message', 'Condition already fulfilled.');
  END IF;

  -- Validate Payment Transaction against Old Loan
  SELECT * INTO v_txn FROM public.loan_transactions WHERE id = p_payment_txn_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment transaction record not found.';
  END IF;

  IF v_txn.loan_application_id != v_cond.old_application_id THEN
    RAISE EXCEPTION 'Payment transaction % belongs to a different loan.', p_payment_txn_id;
  END IF;

  -- Verify Old Loan Interest Balance Position
  v_old_pos := public.get_loan_balance_position(v_cond.old_application_id);
  v_remaining_interest := coalesce((v_old_pos->>'interestAccrued')::numeric, 0) + coalesce((v_old_pos->>'interestOutstanding')::numeric, 0);

  IF v_remaining_interest > 0 THEN
    RAISE EXCEPTION 'Old loan interest due (₹%) is not fully cleared. Condition cannot be fulfilled.', v_remaining_interest;
  END IF;

  -- Update Condition Record
  UPDATE public.loan_renewal_conditions SET
    status = 'fulfilled', fulfilled_by = v_acting_user, fulfilled_at = now(), payment_txn_id = p_payment_txn_id, updated_at = now()
  WHERE id = p_condition_id;

  -- Transition New Loan Application Status to 'approved'
  UPDATE public.loan_applications SET status = 'approved', updated_at = now() WHERE id = v_cond.new_application_id;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'renewal_condition_fulfilled', 'loan_applications', v_cond.new_application_id::text,
    jsonb_build_object('condition_id', p_condition_id, 'payment_txn_id', p_payment_txn_id));

  RETURN jsonb_build_object('ok', true, 'status', 'approved', 'message', 'Renewal condition fulfilled. Application updated to approved.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_fulfill_renewal_condition(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_fulfill_renewal_condition(uuid, uuid, uuid) TO authenticated, service_role;


-- 7. Atomic Collateral Transfer RPC (BEGIN ... COMMIT)
-- Executes ONLY after approval & condition fulfillment!
CREATE OR REPLACE FUNCTION public.rpc_transfer_collateral_assets(
  p_new_application_id uuid,
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_renewal public.loan_renewals%ROWTYPE;
  v_new_loan public.loan_applications%ROWTYPE;
  v_src_asset public.loan_assets%ROWTYPE;
  v_new_asset_id uuid;
  v_transferred_count integer := 0;
  v_idx integer := 1;
BEGIN
  v_acting_user := public.validate_user_identity(p_user_id);

  SELECT * INTO v_renewal FROM public.loan_renewals WHERE new_loan_application_id = p_new_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Renewal lineage record not found for application %', p_new_application_id;
  END IF;

  IF v_renewal.renewal_type != 'renewal_against_existing_collateral' THEN
    RETURN jsonb_build_object('ok', true, 'message', 'No collateral transfer required for additional loan.', 'transferredCount', 0);
  END IF;

  SELECT * INTO v_new_loan FROM public.loan_applications WHERE id = p_new_application_id FOR UPDATE;
  IF v_new_loan.status NOT IN ('approved', 'pending_disbursal', 'disbursed') THEN
    RAISE EXCEPTION 'Collateral transfer requires approved/pending_disbursal loan status. Current status: %', v_new_loan.status;
  END IF;

  -- Lock Source Assets FOR UPDATE and Transfer Atomically
  FOR v_src_asset IN
    SELECT * FROM public.loan_assets
    WHERE loan_application_id = v_renewal.old_loan_application_id AND status = 'pledged'
    ORDER BY sr_no
    FOR UPDATE
  LOOP
    -- Create Destination Asset Row for New Loan with Historical Valuation Snapshot
    INSERT INTO public.loan_assets (
      loan_application_id, sr_no, item_name, other_ornament_name, carat, quantity,
      rate_per_gram, gross_weight, stone_weight, net_weight, weight_22c, amount, status
    ) VALUES (
      p_new_application_id, v_idx, v_src_asset.item_name, v_src_asset.other_ornament_name, v_src_asset.carat, v_src_asset.quantity,
      v_src_asset.rate_per_gram, v_src_asset.gross_weight, v_src_asset.stone_weight, v_src_asset.net_weight, v_src_asset.weight_22c, v_src_asset.amount, 'pledged'
    ) RETURNING id INTO v_new_asset_id;

    -- Update Source Asset Status to 'transferred_to_renewal'
    UPDATE public.loan_assets SET status = 'transferred_to_renewal', updated_at = now() WHERE id = v_src_asset.id;

    -- Record Immutable Transfer Lineage Entry
    INSERT INTO public.loan_asset_transfers (
      source_application_id, destination_application_id, source_asset_id, destination_asset_id,
      transferred_by, transfer_reason, old_asset_status, new_asset_status, valuation_snapshot, asset_details_snapshot
    ) VALUES (
      v_renewal.old_loan_application_id, p_new_application_id, v_src_asset.id, v_new_asset_id,
      v_acting_user, 'RENEWAL_TRANSFER', 'transferred_to_renewal', 'pledged',
      jsonb_build_object('rate_per_gram', v_src_asset.rate_per_gram, 'amount', v_src_asset.amount, 'weight_22c', v_src_asset.weight_22c),
      jsonb_build_object('item_name', v_src_asset.item_name, 'gross_weight', v_src_asset.gross_weight, 'carat', v_src_asset.carat)
    );

    v_transferred_count := v_transferred_count + 1;
    v_idx := v_idx + 1;
  END LOOP;

  IF v_transferred_count = 0 THEN
    RAISE EXCEPTION 'No active pledged assets available for transfer on old loan.';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'collateral_transferred', 'loan_applications', p_new_application_id::text,
    jsonb_build_object('transferred_count', v_transferred_count, 'old_application_id', v_renewal.old_loan_application_id));

  RETURN jsonb_build_object('ok', true, 'transferredCount', v_transferred_count, 'message', v_transferred_count || ' collateral asset(s) transferred successfully.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_transfer_collateral_assets(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_transfer_collateral_assets(uuid, uuid) TO authenticated, service_role;


-- 8. Updated rpc_disburse_loan to ensure Collateral Transfer is executed before disbursement
CREATE OR REPLACE FUNCTION public.rpc_disburse_loan(
  p_application_id uuid,
  p_disburser_id uuid,
  p_mode public.disbursal_mode,
  p_reference text,
  p_denominations jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_acting_user uuid;
  v_loan public.loan_applications%ROWTYPE;
  v_account_id uuid;
  v_schedule_id uuid;
  v_txn_id uuid;
  v_denom_sum numeric := 0;
  v_denom jsonb;
  v_monthly_interest numeric;
  v_due_date date;
  v_i integer;
  v_renewal public.loan_renewals%ROWTYPE;
  v_cond public.loan_renewal_conditions%ROWTYPE;
BEGIN
  -- Authenticated User Identity Check
  v_acting_user := public.validate_user_identity(p_disburser_id);

  IF NOT public.has_permission(v_acting_user, 'loan.disburse') THEN
    RAISE EXCEPTION 'You do not have permission to disburse loans.';
  END IF;

  SELECT * INTO v_loan FROM public.loan_applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Loan application not found.';
  END IF;

  IF v_loan.status NOT IN ('approved', 'pending_disbursal') THEN
    RAISE EXCEPTION 'Only approved loans can be disbursed. Current status: %', v_loan.status;
  END IF;

  -- Disbursement Guard: Check pending renewal conditions
  SELECT * INTO v_cond FROM public.loan_renewal_conditions WHERE new_application_id = p_application_id AND status = 'pending';
  IF FOUND THEN
    RAISE EXCEPTION 'Disbursement blocked: Renewal condition % is pending customer interest payment.', v_cond.condition_text;
  END IF;

  -- Validate Cash Denomination vs Net Disbursement
  IF p_mode = 'cash' THEN
    IF p_denominations IS NULL OR jsonb_array_length(p_denominations) = 0 THEN
      RAISE EXCEPTION 'Cash denominations details are mandatory for cash disbursement.';
    END IF;
    FOR v_denom IN SELECT * FROM jsonb_array_elements(p_denominations) LOOP
      v_denom_sum := v_denom_sum + ((v_denom->>'denomination')::numeric * (v_denom->>'count')::numeric);
    END LOOP;
    IF v_denom_sum != v_loan.net_disbursement THEN
      RAISE EXCEPTION 'Cash denomination total (₹%) does not match net disbursement amount (₹%).', v_denom_sum, v_loan.net_disbursement;
    END IF;
  ELSE
    IF p_reference IS NULL OR trim(p_reference) = '' THEN
      RAISE EXCEPTION 'Transaction reference/UTR number is mandatory for non-cash disbursement.';
    END IF;
  END IF;

  -- Execute Collateral Transfer if renewal against existing collateral
  SELECT * INTO v_renewal FROM public.loan_renewals WHERE new_loan_application_id = p_application_id;
  IF FOUND AND v_renewal.renewal_type = 'renewal_against_existing_collateral' THEN
    PERFORM public.rpc_transfer_collateral_assets(p_application_id, v_acting_user);
  END IF;

  -- Update New Loan Application Status to 'disbursed'
  UPDATE public.loan_applications SET
    status = 'disbursed',
    disbursed_at = now(),
    maturity_date = (current_date + (v_loan.tenure_months || ' months')::interval)::date,
    updated_at = now()
  WHERE id = p_application_id;

  -- Upsert Loan Account
  INSERT INTO public.loan_accounts (
    loan_application_id, loan_id, disbursed_amount, disbursement_date, maturity_date, emi_amount, status
  ) VALUES (
    p_application_id, v_loan.loan_id, v_loan.loan_amount, current_date,
    (current_date + (v_loan.tenure_months || ' months')::interval)::date,
    round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2), 'active'
  ) ON CONFLICT (loan_application_id) DO UPDATE SET
    disbursed_amount = EXCLUDED.disbursed_amount,
    disbursement_date = EXCLUDED.disbursement_date,
    maturity_date = EXCLUDED.maturity_date,
    status = 'active',
    updated_at = now()
  RETURNING id INTO v_account_id;

  -- Create Repayment Schedule Header Version 1
  INSERT INTO public.repayment_schedules (
    loan_application_id, version, is_current, start_date, interval_days, generated_by
  ) VALUES (
    p_application_id, 1, true, current_date, 30, v_acting_user
  ) RETURNING id INTO v_schedule_id;

  -- Generate Installments (30-day intervals, Interest-only + Bullet Principal)
  v_monthly_interest := round((v_loan.loan_amount * v_loan.roi) / 1200.0, 2);
  FOR v_i IN 1..v_loan.tenure_months LOOP
    v_due_date := current_date + (30 * v_i);
    INSERT INTO public.repayment_schedule_items (
      schedule_id, installment_no, due_date, principal, interest, fees, total_due, closing_principal, status
    ) VALUES (
      v_schedule_id, v_i, v_due_date,
      CASE WHEN v_i = v_loan.tenure_months THEN v_loan.loan_amount ELSE 0 END,
      v_monthly_interest, 0,
      (CASE WHEN v_i = v_loan.tenure_months THEN v_loan.loan_amount ELSE 0 END) + v_monthly_interest,
      v_loan.loan_amount, 'pending'
    );
  END LOOP;

  -- Ledger Posting for New Loan Disbursement
  INSERT INTO public.loan_transactions (
    loan_application_id, txn_type, txn_date, amount, direction, payment_mode, reference, narration, cash_denominations, created_by
  ) VALUES (
    p_application_id, 'disbursement', current_date, v_loan.net_disbursement, 1,
    CASE WHEN p_mode = 'cash' THEN 'cash'::public.payment_mode ELSE 'bank_transfer'::public.payment_mode END,
    nullif(trim(p_reference),''), 'Loan Disbursement', coalesce(p_denominations, '[]'::jsonb), v_acting_user
  ) RETURNING id INTO v_txn_id;

  INSERT INTO public.loan_disbursements (
    loan_application_id, disbursed_amount, disbursal_mode, reference, cash_denominations, disbursed_by
  ) VALUES (
    p_application_id, v_loan.net_disbursement, p_mode, nullif(trim(p_reference),''), coalesce(p_denominations, '[]'::jsonb), v_acting_user
  );

  INSERT INTO public.audit_logs (actor_id, action, entity, entity_id, after_data)
  VALUES (v_acting_user, 'loan_disbursed', 'loan_applications', p_application_id::text, jsonb_build_object('net_disbursement', v_loan.net_disbursement, 'mode', p_mode));

  RETURN jsonb_build_object('ok', true, 'message', v_loan.loan_id || ' disbursed successfully.');
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_disburse_loan(uuid, uuid, public.disbursal_mode, text, jsonb) TO authenticated, service_role;



-- ============================================================================
-- STORAGE BUCKETS & STORAGE RLS POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, avif_autodetection, file_size_limit, allowed_mime_types)
VALUES 
  ('customer-photos', 'customer-photos', false, false, 10485760, ARRAY['image/jpeg', 'image/png']),
  ('loan-assets', 'loan-assets', false, false, 10485760, ARRAY['image/jpeg', 'image/png']),
  ('kyc-documents', 'kyc-documents', false, false, 15728640, ARRAY['image/jpeg', 'image/png', 'application/pdf']),
  ('loan-documents', 'loan-documents', false, false, 20971520, ARRAY['image/jpeg', 'image/png', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "staff read customer photos" ON storage.objects;
CREATE POLICY "staff read customer photos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'customer-photos');

DROP POLICY IF EXISTS "staff upload customer photos" ON storage.objects;
CREATE POLICY "staff upload customer photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'customer-photos');

DROP POLICY IF EXISTS "staff read loan assets" ON storage.objects;
CREATE POLICY "staff read loan assets" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'loan-assets');

DROP POLICY IF EXISTS "staff upload loan assets" ON storage.objects;
CREATE POLICY "staff upload loan assets" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'loan-assets');

DROP POLICY IF EXISTS "staff delete loan assets" ON storage.objects;
CREATE POLICY "staff delete loan assets" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'loan-assets');

DROP POLICY IF EXISTS "staff read kyc docs" ON storage.objects;
CREATE POLICY "staff read kyc docs" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'kyc-documents');

DROP POLICY IF EXISTS "staff upload kyc docs" ON storage.objects;
CREATE POLICY "staff upload kyc docs" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'kyc-documents');

DROP POLICY IF EXISTS "staff read loan docs" ON storage.objects;
CREATE POLICY "staff read loan docs" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'loan-documents');

DROP POLICY IF EXISTS "staff upload loan docs" ON storage.objects;
CREATE POLICY "staff upload loan docs" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'loan-documents');

