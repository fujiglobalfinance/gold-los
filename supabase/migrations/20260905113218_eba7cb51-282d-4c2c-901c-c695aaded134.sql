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