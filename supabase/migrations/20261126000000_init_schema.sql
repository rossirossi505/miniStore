-- Mini Ops: initial schema
-- Rules: money is integer pence. Units are one-offs. Status changes go through functions.

---------------------------------------------------------------------
-- Types
---------------------------------------------------------------------
create type public.user_role as enum ('staff', 'admin');
create type public.unit_status as enum ('in_stock', 'reserved', 'sold', 'written_off');
create type public.order_status as enum ('draft', 'committed', 'delivered', 'cancelled');
create type public.payment_method as enum ('cash', 'card', 'bank_transfer', 'finance');

---------------------------------------------------------------------
-- Profiles (one per Supabase Auth user)
---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._-]{3,30}$'),
  full_name text not null,
  role public.user_role not null default 'staff',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

---------------------------------------------------------------------
-- Units: every item is a one-off with its own SKU
---------------------------------------------------------------------
create sequence public.unit_sku_seq start 1000;

create table public.units (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique default ('MO-' || nextval('public.unit_sku_seq')::text),
  title text not null check (length(title) between 1 and 200),
  description text,
  category text,
  location text,
  price_pence integer not null check (price_pence >= 0),
  status public.unit_status not null default 'in_stock',
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index units_status_idx on public.units (status);

-- Cost lives in its own table so RLS can hide it from staff (RLS works on rows, not columns).
create table public.unit_costs (
  unit_id uuid primary key references public.units (id) on delete cascade,
  cost_pence integer not null check (cost_pence >= 0),
  supplier text
);

-- Append-only audit trail
create table public.unit_events (
  id bigint generated always as identity primary key,
  unit_id uuid not null references public.units (id),
  event_type text not null,
  detail jsonb not null default '{}'::jsonb,
  actor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index unit_events_unit_idx on public.unit_events (unit_id, created_at);

---------------------------------------------------------------------
-- Orders, lines, payments
---------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  status public.order_status not null default 'draft',
  customer_name text not null check (length(customer_name) > 0),
  customer_phone text,
  customer_email text,
  delivery_address text,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  committed_at timestamptz,
  delivered_at timestamptz
);

create table public.order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  unit_id uuid not null references public.units (id),
  price_pence integer not null check (price_pence >= 0), -- price at time of sale
  released_at timestamptz,                               -- set when removed or order cancelled
  created_at timestamptz not null default now()
);
create index order_lines_order_idx on public.order_lines (order_id);

-- The database itself guarantees a unit can only be on ONE live order line.
create unique index order_lines_one_active_per_unit
  on public.order_lines (unit_id) where released_at is null;

-- Append-only. Refunds are negative amounts.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  method public.payment_method not null,
  amount_pence integer not null check (amount_pence <> 0),
  reference text,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);

---------------------------------------------------------------------
-- Views (security_invoker: they obey the caller's RLS)
---------------------------------------------------------------------
create view public.order_totals with (security_invoker = true) as
select
  o.id as order_id,
  coalesce((select sum(l.price_pence) from public.order_lines l
            where l.order_id = o.id and l.released_at is null), 0) as total_pence,
  coalesce((select sum(p.amount_pence) from public.payments p
            where p.order_id = o.id), 0) as paid_pence
from public.orders o;

-- Staff get zero rows here because unit_costs is admin-only under RLS.
create view public.unit_margins with (security_invoker = true) as
select
  u.id as unit_id,
  u.sku,
  u.title,
  l.price_pence as sold_price_pence,
  c.cost_pence,
  l.price_pence - c.cost_pence as margin_pence
from public.units u
join public.unit_costs c on c.unit_id = u.id
join public.order_lines l on l.unit_id = u.id and l.released_at is null
where u.status = 'sold';

---------------------------------------------------------------------
-- Triggers
---------------------------------------------------------------------
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger units_set_updated_at
before update on public.units
for each row execute function public.set_updated_at();

create function public.log_unit_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.unit_events (unit_id, event_type, detail, actor_id)
    values (new.id, 'created',
            jsonb_build_object('status', new.status, 'price_pence', new.price_pence),
            auth.uid());
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.unit_events (unit_id, event_type, detail, actor_id)
    values (new.id, 'status_changed',
            jsonb_build_object('from', old.status, 'to', new.status),
            auth.uid());
  end if;

  if new.price_pence is distinct from old.price_pence then
    insert into public.unit_events (unit_id, event_type, detail, actor_id)
    values (new.id, 'price_changed',
            jsonb_build_object('from', old.price_pence, 'to', new.price_pence),
            auth.uid());
  end if;

  return new;
end $$;

create trigger units_log_changes
after insert or update on public.units
for each row execute function public.log_unit_changes();

---------------------------------------------------------------------
-- Helper: the caller's role (null if not a profile or inactive)
---------------------------------------------------------------------
create function public.current_user_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.profiles p
  where p.id = (select auth.uid()) and p.active
$$;

---------------------------------------------------------------------
-- Business-rule functions. Status changes ONLY happen here.
---------------------------------------------------------------------
create function public.create_unit(
  p_title text, p_description text, p_category text, p_location text,
  p_price_pence integer, p_cost_pence integer, p_supplier text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if public.current_user_role() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  insert into public.units (title, description, category, location, price_pence, created_by)
  values (p_title, p_description, p_category, p_location, p_price_pence, auth.uid())
  returning id into v_id;

  insert into public.unit_costs (unit_id, cost_pence, supplier)
  values (v_id, p_cost_pence, p_supplier);

  return v_id;
end $$;

create function public.set_unit_price(p_unit_id uuid, p_price_pence integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.current_user_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;

  update public.units set price_pence = p_price_pence
  where id = p_unit_id and status = 'in_stock';
  if not found then
    raise exception 'unit not found or not in stock';
  end if;
end $$;

create function public.add_unit_to_order(p_order_id uuid, p_unit_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_status public.order_status;
  v_price integer;
  v_line uuid;
begin
  if public.current_user_role() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select status into v_status from public.orders where id = p_order_id for update;
  if v_status is null then raise exception 'order not found'; end if;
  if v_status <> 'draft' then raise exception 'order is not a draft'; end if;

  -- Atomic claim: only one caller can move a unit from in_stock to reserved.
  update public.units set status = 'reserved'
  where id = p_unit_id and status = 'in_stock'
  returning price_pence into v_price;
  if not found then raise exception 'unit is not available'; end if;

  insert into public.order_lines (order_id, unit_id, price_pence)
  values (p_order_id, p_unit_id, v_price)
  returning id into v_line;

  return v_line;
end $$;

create function public.remove_unit_from_order(p_line_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order_id uuid;
  v_unit_id uuid;
  v_status public.order_status;
begin
  if public.current_user_role() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select order_id, unit_id into v_order_id, v_unit_id
  from public.order_lines where id = p_line_id;
  if v_order_id is null then raise exception 'line not found'; end if;

  select status into v_status from public.orders where id = v_order_id for update;
  if v_status <> 'draft' then raise exception 'order is not a draft'; end if;

  update public.order_lines set released_at = now()
  where id = p_line_id and released_at is null;
  if not found then raise exception 'line already removed'; end if;

  update public.units set status = 'in_stock' where id = v_unit_id;
end $$;

create function public.commit_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_status public.order_status;
  v_lines integer;
begin
  if public.current_user_role() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select status into v_status from public.orders where id = p_order_id for update;
  if v_status is null then raise exception 'order not found'; end if;
  if v_status <> 'draft' then raise exception 'only draft orders can be committed'; end if;

  select count(*) into v_lines from public.order_lines
  where order_id = p_order_id and released_at is null;
  if v_lines = 0 then raise exception 'order has no lines'; end if;

  update public.units set status = 'sold'
  where id in (select unit_id from public.order_lines
               where order_id = p_order_id and released_at is null);

  update public.orders set status = 'committed', committed_at = now()
  where id = p_order_id;
end $$;

create function public.mark_delivered(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_status public.order_status;
begin
  if public.current_user_role() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select status into v_status from public.orders where id = p_order_id for update;
  if v_status is null then raise exception 'order not found'; end if;
  if v_status <> 'committed' then raise exception 'only committed orders can be delivered'; end if;

  update public.orders set status = 'delivered', delivered_at = now()
  where id = p_order_id;
end $$;

create function public.cancel_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_status public.order_status;
begin
  if public.current_user_role() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;

  select status into v_status from public.orders where id = p_order_id for update;
  if v_status is null then raise exception 'order not found'; end if;
  if v_status in ('delivered', 'cancelled') then
    raise exception 'order cannot be cancelled from status %', v_status;
  end if;
  if v_status = 'committed' and public.current_user_role() <> 'admin' then
    raise exception 'only an admin can cancel a committed order' using errcode = '42501';
  end if;

  -- Put the units back on the shelf, then release the lines.
  update public.units set status = 'in_stock'
  where id in (select unit_id from public.order_lines
               where order_id = p_order_id and released_at is null);

  update public.order_lines set released_at = now()
  where order_id = p_order_id and released_at is null;

  update public.orders set status = 'cancelled' where id = p_order_id;
end $$;
