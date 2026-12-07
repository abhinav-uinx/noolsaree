-- =====================================================================
-- NOOLSAREE — Supabase database schema (current state, for reference)
-- Project: hhndxhyxphmrvfdfrzon   ·   Already applied — do not run twice.
-- To rebuild on a NEW empty Supabase project, run this file once in the
-- SQL editor, then load seed data (products, collections, site_settings).
-- =====================================================================

-- ---------- catalogue ----------
create table public.collections (
  id bigint generated always as identity primary key,
  slug text unique not null,
  name text not null,
  note text default '',
  image text default '',
  sort int not null default 0,
  visible boolean not null default true
);

create table public.products (
  id bigint generated always as identity primary key,
  sku text unique not null,
  name text not null,
  type_label text default '',
  kind text not null check (kind in ('saree','blouse','half','ornament','look')),
  price integer not null default 0 check (price >= 0),
  discount_pct integer not null default 0 check (discount_pct between 0 and 90),
  image text default '', image_back text default '', model_image text default '',
  tags text[] not null default '{}',
  sections text[] not null default '{}',          -- looks | pick | rack | bridal
  collection_id bigint references public.collections(id) on delete set null,
  sort int not null default 0,
  active boolean not null default true,
  stock integer not null default 10 check (stock >= 0),   -- reduced by place_order, restored when an item is cancelled
  meta jsonb not null default '{}'::jsonb,         -- colours / photo position / bridal fabric
  updated_at timestamptz not null default now()
);
create index on public.products (kind);
create index on public.products using gin (sections);

-- dress -> ornaments / blouse shown as "Pairs with"
create table public.product_links (
  product_id bigint references public.products(id) on delete cascade,
  linked_id bigint references public.products(id) on delete cascade,
  sort int not null default 0,
  primary key (product_id, linked_id),
  check (product_id <> linked_id)
);

create table public.site_settings (           -- hero, ticker, sale, sections, reels, contact
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------- people ----------
-- Admins sign in through the Python backend. password = salted bcrypt hash.
create table public.admin (
  uuid uuid primary key default gen_random_uuid(),
  name text not null default '',
  email text not null unique check (email = lower(email) and position('@' in email) > 1),
  -- Argon2id hash of HMAC-SHA256(ADMIN_PEPPER, password); old bcrypt hashes upgrade at next sign-in
  password text not null check (password like '$argon2id$v=19$m=%' or password like '$2_$%'),
  pepper_id text check (pepper_id is null or pepper_id ~ '^p[0-9]+$'),
  session_version integer not null default 1 check (session_version >= 1),   -- bump = sign out everywhere
  password_changed_at timestamptz not null default now(),
  last_login_at timestamptz,
  created_at timestamptz not null default now()
);

-- Admin sign-in attempts (shared lockout across server copies; IPs stored only as keyed hashes)
create table public.admin_login_events (
  id bigint generated always as identity primary key,
  email text not null check (length(email) <= 254),
  ip_hash text not null check (length(ip_hash) = 32),
  ok boolean not null,
  at timestamptz not null default now()
);
create index admin_login_events_email_at on public.admin_login_events (email, at desc) where not ok;
create index admin_login_events_ip_at on public.admin_login_events (ip_hash, at desc) where not ok;
create index admin_login_events_at on public.admin_login_events (at);
alter table public.admin_login_events enable row level security;
alter table public.admin_login_events force row level security;
revoke all on table public.admin_login_events from anon, authenticated;

-- Customers sign in with Supabase Auth (their passwords live, hashed, in auth.users).
create table public.customers (
  uuid uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  email text not null,
  phone text not null default '',
  created_at timestamptz not null default now()
);

create table public.cart_items (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  size text not null default '',
  qty integer not null default 1 check (qty between 1 and 20),
  created_at timestamptz not null default now(),
  unique (user_id, product_id, size)
);

create table public.wishlist (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id bigint not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

-- ---------- orders ----------
create table public.orders (
  id bigint generated always as identity primary key,
  order_number text generated always as ('NS-' || (100000 + id)::text) stored unique,
  customer_uuid uuid not null references public.customers(uuid) on delete restrict,
  status text not null default 'placed' check (status in ('placed','confirmed','shipped','out_for_delivery','delivered','cancelled','returned')),
  payment_method text not null default 'cod' check (payment_method in ('cod','upi_on_confirmation')),
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','refunded')),
  ship_name text not null, ship_phone text not null,
  ship_line1 text not null, ship_line2 text not null default '',
  ship_city text not null, ship_state text not null, ship_pincode text not null,
  ship_country text not null default 'India',
  note text not null default '',
  subtotal integer not null default 0, discount integer not null default 0,
  shipping integer not null default 0, total integer not null default 0,
  expected_delivery date,
  courier text not null default '', tracking_number text not null default '',
  admin_note text not null default '',
  placed_at timestamptz not null default now(),
  confirmed_at timestamptz, shipped_at timestamptz, out_for_delivery_at timestamptz,
  delivered_at timestamptz, cancelled_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.ordered_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  product_id bigint references public.products(id) on delete set null,
  sku text not null default '', name text not null, type_label text not null default '',
  image text not null default '', size text not null default '',
  qty integer not null check (qty > 0),
  mrp integer not null, discount_pct integer not null default 0, unit_price integer not null,
  line_total integer generated always as (unit_price * qty) stored,
  status text not null default 'active' check (status in ('active','cancelled','returned','replaced')),
  created_at timestamptz not null default now()
);

create table public.complaints (               -- only within 2 days of delivery (enforced in raise_complaint)
  id bigint generated always as identity primary key,
  complaint_number text generated always as ('CMP-' || (1000 + id)::text) stored unique,
  ordered_item_id bigint not null references public.ordered_items(id) on delete cascade,
  order_id bigint not null references public.orders(id) on delete cascade,
  customer_uuid uuid not null references public.customers(uuid) on delete cascade,
  reason text not null check (reason in ('damaged','wrong_item','colour_or_size','quality','missing_item','other')),
  details text not null default '', photo_url text not null default '',
  status text not null default 'open' check (status in ('open','in_review','resolved','rejected')),
  resolution text not null default '',
  created_at timestamptz not null default now(), resolved_at timestamptz
);

create table public.cancellation_requests (    -- only before the order ships (enforced in request_cancellation)
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  ordered_item_id bigint references public.ordered_items(id) on delete cascade,  -- null = whole order
  customer_uuid uuid not null references public.customers(uuid) on delete cascade,
  reason text not null default '', details text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text not null default '',
  created_at timestamptz not null default now(), decided_at timestamptz
);

-- ---------- security ----------
-- "admin" inside the database = the backend's service role (secret key).
create function public.is_admin() returns boolean language sql stable security definer set search_path = public
as $$ select coalesce(auth.role() = 'service_role', false) $$;

alter table public.admin enable row level security;          -- no policies: browsers can never read it
revoke all on public.admin from anon, authenticated;
alter table public.collections enable row level security;
alter table public.products enable row level security;
alter table public.product_links enable row level security;
alter table public.site_settings enable row level security;
alter table public.customers enable row level security;
alter table public.cart_items enable row level security;
alter table public.wishlist enable row level security;
alter table public.orders enable row level security;
alter table public.ordered_items enable row level security;
alter table public.complaints enable row level security;
alter table public.cancellation_requests enable row level security;

create policy "public read collections" on public.collections for select using (visible or public.is_admin());
create policy "public read products" on public.products for select using (active or public.is_admin());
create policy "public read links" on public.product_links for select using (true);
create policy "public read settings" on public.site_settings for select using (true);
create policy "own customer row" on public.customers for select using (uuid = auth.uid() or public.is_admin());
create policy "update own customer row" on public.customers for update using (uuid = auth.uid()) with check (uuid = auth.uid());
revoke update on public.customers from authenticated, anon;
grant update (name, phone) on public.customers to authenticated;
create policy "own cart" on public.cart_items for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own wishlist" on public.wishlist for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own orders" on public.orders for select using (customer_uuid = auth.uid() or public.is_admin());
create policy "own items" on public.ordered_items for select using (public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.customer_uuid = auth.uid()));
create policy "own complaints" on public.complaints for select using (customer_uuid = auth.uid() or public.is_admin());
create policy "own cancellations" on public.cancellation_requests for select using (customer_uuid = auth.uid() or public.is_admin());
-- All catalogue/order WRITES happen through the backend (service role bypasses RLS)
-- or through the security-definer functions below.

-- new Supabase Auth user -> customers row
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.customers (uuid, name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), new.email) on conflict (uuid) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- order functions (see the live database for full bodies) ----------
-- place_order(p_ship jsonb, p_note text, p_payment text) -> {id, order_number, total}
--     signed-in customer only; validates address, PIN (6 digits) and mobile; prices are
--     computed on the server (product discount or site-wide sale, whichever is bigger);
--     copies the bag into ordered_items and empties the bag.
-- request_cancellation(p_order, p_item, p_reason, p_details)  -> only while placed/confirmed
-- raise_complaint(p_item, p_reason, p_details, p_photo)       -> only within 2 days of delivered_at
-- decide_cancellation(p_id, p_approve, p_note)                -> backend only
-- admin_set_item_status(p_item, p_status)                     -> backend only
-- recalc_order(p_order)                                       -> internal
-- Triggers: orders_touch (status timestamps), orders_after_cancel (cancels items).

-- ---------- reporting views (backend only) ----------
-- order_overview, complaint_overview, cancellation_overview  (security_invoker)

-- ---------- storage ----------
-- Public bucket "media" for uploaded images/videos. Only the backend uploads.


-- ---------------------------------------------------------------------------
-- Security hardening (applied as migration "security_hardening_sessions_ratelimit_audit")
-- ---------------------------------------------------------------------------
create or replace function public.is_admin() returns boolean
  language sql stable security invoker set search_path = public
as $$ select coalesce(auth.role() = 'service_role', false); $$;

create table public.admin_sessions (
  id uuid primary key,
  admin_uuid uuid not null references public.admin(uuid) on delete cascade,
  ua_hash text not null check (length(ua_hash) = 32),
  ip_hash text not null check (length(ip_hash) = 32),
  device text not null default '' check (length(device) <= 120),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create table public.api_rate_limits (
  key text not null check (length(key) <= 200),
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);
-- hit_rate_limit(key, limit, window_seconds) → 0 or seconds to wait (service role only)
create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_uuid uuid references public.admin(uuid) on delete set null,
  admin_email text not null default '',
  method text not null check (method in ('POST','PUT','PATCH','DELETE')),
  path text not null,
  status integer not null,
  ip_hash text not null default '',
  at timestamptz not null default now()
);
-- all three: RLS enabled + forced, no policies, revoked from anon/authenticated
