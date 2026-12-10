-- SkillWorks foundation schema: entities, constraints, indexes.
-- Non-destructive: only creates objects that do not already exist.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- enums
do $$ begin
  create type public.user_role as enum ('customer', 'artisan');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.request_type as enum ('production', 'repair');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.request_status as enum ('draft', 'open', 'ordered', 'completed', 'cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.ai_status as enum ('not_requested', 'succeeded', 'failed', 'manual');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.product_category as enum ('bags', 'clothing', 'accessories', 'home_textiles');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.service_type as enum ('production', 'repair');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.material_condition as enum ('new', 'recovered');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.material_unit as enum ('kg', 'm', 'pieces');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.quality_grade as enum ('A', 'B', 'C');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.fulfilment_route as enum ('repair', 'recovered_production', 'new_production');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.quotation_status as enum ('submitted', 'accepted', 'rejected', 'withdrawn');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.order_status as enum (
    'pending_acceptance', 'accepted', 'in_progress', 'ready_for_confirmation',
    'completed', 'rejected', 'cancelled');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.data_provenance as enum ('estimated', 'measured', 'declared');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.material_preference as enum ('prefer_recovered', 'recovered_only', 'new_only', 'no_preference');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------- shared trigger
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------- platform settings
create table if not exists public.platform_settings (
  id boolean primary key default true check (id),
  commission_rate numeric(5,4) not null default 0.05 check (commission_rate >= 0 and commission_rate < 1),
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (id) values (true) on conflict do nothing;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  full_name text not null check (char_length(full_name) between 1 and 120),
  phone text check (phone is null or char_length(phone) <= 30),
  location_district text check (location_district is null or char_length(location_district) <= 80),
  is_admin boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- workshops
create table if not exists public.workshops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  description text check (description is null or char_length(description) <= 2000),
  location_district text check (location_district is null or char_length(location_district) <= 80),
  location_detail text check (location_detail is null or char_length(location_detail) <= 200),
  offers_delivery boolean not null default false,
  is_accepting_orders boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists workshops_updated_at on public.workshops;
create trigger workshops_updated_at before update on public.workshops
  for each row execute function public.set_updated_at();

create table if not exists public.workshop_capabilities (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  product_category public.product_category not null,
  service public.service_type not null,
  equipment text check (equipment is null or char_length(equipment) <= 500),
  weekly_capacity_units integer not null check (weekly_capacity_units > 0 and weekly_capacity_units <= 100000),
  min_lead_time_days integer not null default 1 check (min_lead_time_days between 0 and 365),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workshop_id, product_category, service)
);
create index if not exists workshop_capabilities_lookup_idx
  on public.workshop_capabilities (product_category, service);
drop trigger if exists workshop_capabilities_updated_at on public.workshop_capabilities;
create trigger workshop_capabilities_updated_at before update on public.workshop_capabilities
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- materials (workshop inventory)
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  material_type text not null check (material_type ~ '^[a-z][a-z0-9_]{1,40}$'),
  condition public.material_condition not null,
  unit public.material_unit not null,
  quantity_available numeric(12,3) not null check (quantity_available >= 0),
  quantity_reserved numeric(12,3) not null default 0 check (quantity_reserved >= 0),
  quality_grade public.quality_grade not null default 'B',
  colour text check (colour is null or char_length(colour) <= 60),
  suitable_for public.product_category[] not null default '{}',
  provenance public.data_provenance not null default 'declared',
  notes text check (notes is null or char_length(notes) <= 1000),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint materials_reserved_le_available check (quantity_reserved <= quantity_available)
);
create index if not exists materials_workshop_idx on public.materials (workshop_id);
drop trigger if exists materials_updated_at on public.materials;
create trigger materials_updated_at before update on public.materials
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- requests
create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  status public.request_status not null default 'draft',
  request_type public.request_type not null default 'production',
  title text not null check (char_length(title) between 3 and 140),
  raw_description text not null check (char_length(raw_description) between 10 and 4000),
  product_category public.product_category,
  product text check (product is null or char_length(product) <= 120),
  quantity integer check (quantity is null or (quantity > 0 and quantity <= 100000)),
  dimensions text check (dimensions is null or char_length(dimensions) <= 200),
  colour text check (colour is null or char_length(colour) <= 120),
  intended_use text check (intended_use is null or char_length(intended_use) <= 500),
  required_materials text[] not null default '{}',
  material_preference public.material_preference not null default 'no_preference',
  budget_ugx bigint check (budget_ugx is null or budget_ugx > 0),
  budget_is_mandatory boolean not null default false,
  deadline date,
  special_requirements text check (special_requirements is null or char_length(special_requirements) <= 2000),
  missing_information text[] not null default '{}',
  image_observations text[] not null default '{}',
  reference_image_path text check (reference_image_path is null or char_length(reference_image_path) <= 300),
  location_district text check (location_district is null or char_length(location_district) <= 80),
  ai_status public.ai_status not null default 'not_requested',
  ai_model text,
  ai_extraction jsonb,
  requirements_confirmed_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists requests_customer_idx on public.requests (customer_id, created_at desc);
create index if not exists requests_status_idx on public.requests (status);
drop trigger if exists requests_updated_at on public.requests;
create trigger requests_updated_at before update on public.requests
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- matches (engine output)
create table if not exists public.request_matches (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  route public.fulfilment_route not null,
  eligible boolean not null,
  score numeric(6,4) check (score is null or (score >= 0 and score <= 1)),
  score_components jsonb not null default '{}',
  material_summary jsonb not null default '[]',
  reasons text[] not null default '{}',
  exclusion_reasons text[] not null default '{}',
  engine_version text not null,
  computed_at timestamptz not null default now(),
  unique (request_id, workshop_id, route)
);
create index if not exists request_matches_workshop_idx on public.request_matches (workshop_id) where eligible;

-- ---------------------------------------------------------------- quotations
create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  workshop_id uuid not null references public.workshops (id) on delete cascade,
  route public.fulfilment_route not null,
  status public.quotation_status not null default 'submitted',
  total_price_ugx bigint not null check (total_price_ugx > 0),
  expected_completion_date date not null,
  method text not null check (char_length(method) between 3 and 2000),
  assumptions text check (assumptions is null or char_length(assumptions) <= 2000),
  valid_until date not null,
  -- Artisan-declared conventional (all-new) material requirement for the same job, used as the
  -- comparable baseline for new-material reduction. Null when not declared.
  baseline_new_material_qty numeric(12,3) check (baseline_new_material_qty is null or baseline_new_material_qty >= 0),
  baseline_unit public.material_unit,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint quotations_baseline_unit check ((baseline_new_material_qty is null) = (baseline_unit is null))
);
create unique index if not exists quotations_one_active_per_route
  on public.quotations (request_id, workshop_id, route) where status = 'submitted';
create index if not exists quotations_request_idx on public.quotations (request_id);
drop trigger if exists quotations_updated_at on public.quotations;
create trigger quotations_updated_at before update on public.quotations
  for each row execute function public.set_updated_at();

create table if not exists public.quotation_materials (
  id uuid primary key default gen_random_uuid(),
  quotation_id uuid not null references public.quotations (id) on delete cascade,
  material_id uuid references public.materials (id) on delete set null,
  material_type text not null check (material_type ~ '^[a-z][a-z0-9_]{1,40}$'),
  condition public.material_condition not null,
  unit public.material_unit not null,
  quantity numeric(12,3) not null check (quantity > 0),
  created_at timestamptz not null default now()
);
create index if not exists quotation_materials_quotation_idx on public.quotation_materials (quotation_id);

-- ---------------------------------------------------------------- orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete restrict,
  quotation_id uuid not null unique references public.quotations (id) on delete restrict,
  customer_id uuid not null references public.profiles (id) on delete restrict,
  workshop_id uuid not null references public.workshops (id) on delete restrict,
  status public.order_status not null default 'pending_acceptance',
  total_price_ugx bigint not null check (total_price_ugx > 0),
  commission_rate numeric(5,4) not null check (commission_rate >= 0 and commission_rate < 1),
  quotation_snapshot jsonb not null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
-- At most one live order per request (prevents duplicate orders under concurrency).
create unique index if not exists orders_one_live_per_request
  on public.orders (request_id) where status not in ('rejected', 'cancelled');
create index if not exists orders_customer_idx on public.orders (customer_id);
create index if not exists orders_workshop_idx on public.orders (workshop_id);
drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  from_status public.order_status,
  to_status public.order_status not null,
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_idx on public.order_events (order_id, created_at);

-- Measured material use recorded by the artisan for an order.
create table if not exists public.material_usage (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  material_id uuid references public.materials (id) on delete set null,
  material_type text not null check (material_type ~ '^[a-z][a-z0-9_]{1,40}$'),
  condition public.material_condition not null,
  unit public.material_unit not null,
  quantity_used numeric(12,3) not null check (quantity_used > 0),
  provenance public.data_provenance not null default 'measured',
  recorded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists material_usage_order_idx on public.material_usage (order_id);

-- Completed-transaction outcomes. One per order: no double counting.
create table if not exists public.impact_records (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete restrict,
  customer_id uuid not null references public.profiles (id) on delete restrict,
  workshop_id uuid not null references public.workshops (id) on delete restrict,
  request_type public.request_type not null,
  route public.fulfilment_route not null,
  order_value_ugx bigint not null check (order_value_ugx > 0),
  commission_rate numeric(5,4) not null,
  commission_ugx bigint not null check (commission_ugx >= 0),
  artisan_proceeds_ugx bigint not null,
  comparable_conventional_price_ugx bigint,
  customer_savings_ugx bigint,
  unit public.material_unit,
  baseline_new_material_qty numeric(12,3),
  actual_new_material_qty numeric(12,3) not null default 0,
  recovered_material_qty numeric(12,3) not null default 0,
  new_material_reduction_qty numeric(12,3),
  new_material_reduction_pct numeric(6,2),
  provenance public.data_provenance not null default 'measured',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists impact_records_customer_idx on public.impact_records (customer_id);
create index if not exists impact_records_workshop_idx on public.impact_records (workshop_id);

-- AI call log used for per-user rate limiting of the Gemini edge function.
create table if not exists public.ai_requests_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists ai_requests_log_user_idx on public.ai_requests_log (user_id, created_at desc);
