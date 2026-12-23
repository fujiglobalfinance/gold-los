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