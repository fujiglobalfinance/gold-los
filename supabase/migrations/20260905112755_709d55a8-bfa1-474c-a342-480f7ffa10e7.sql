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
