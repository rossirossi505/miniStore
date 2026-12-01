-- Mini Ops: row-level security, table grants and function permissions
--
-- Model:
--   * Everything is deny-by-default. If there is no policy, nobody gets in.
--   * "staff" and "admin" are roles stored in public.profiles, never in the client.
--   * An inactive profile behaves as if it had no role at all.
--   * Staff do day-to-day work; admins also see cost/margin and manage users.
--   * Status changes are NOT allowed through plain UPDATEs (column grants below);
--     they only happen through the security-definer functions in migration 1.

---------------------------------------------------------------------
-- 1. Turn RLS on for every table
---------------------------------------------------------------------
alter table public.profiles    enable row level security;
alter table public.units       enable row level security;
alter table public.unit_costs  enable row level security;
alter table public.unit_events enable row level security;
alter table public.orders      enable row level security;
alter table public.order_lines enable row level security;
alter table public.payments    enable row level security;

---------------------------------------------------------------------
-- 2. Table privileges (RLS filters rows; grants limit tables/columns)
---------------------------------------------------------------------
revoke all on table
  public.profiles, public.units, public.unit_costs, public.unit_events,
  public.orders, public.order_lines, public.payments,
  public.order_totals, public.unit_margins
from anon, authenticated;

grant select on table
  public.profiles, public.units, public.unit_costs, public.unit_events,
  public.orders, public.order_lines, public.payments,
  public.order_totals, public.unit_margins
to authenticated;

-- Staff may edit descriptive fields on a unit, but never status, price or cost.
grant update (title, description, category, location) on public.units to authenticated;

-- Orders: create a draft and edit customer details. Never write status directly.
grant insert (customer_name, customer_phone, customer_email, delivery_address, created_by)
  on public.orders to authenticated;
grant update (customer_name, customer_phone, customer_email, delivery_address)
  on public.orders to authenticated;

-- Payments: insert only (append-only ledger).
grant insert (order_id, method, amount_pence, reference, created_by)
  on public.payments to authenticated;

-- Profiles: admins edit these (policy below). New users are created server-side
-- with the service-role key, not from the browser.
grant update (full_name, role, active) on public.profiles to authenticated;

---------------------------------------------------------------------
-- 3. Policies
---------------------------------------------------------------------

-- profiles --------------------------------------------------------
create policy "profiles: read own, admins read all"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select public.current_user_role()) = 'admin'
  );

create policy "profiles: admins update"
  on public.profiles for update to authenticated
  using ((select public.current_user_role()) = 'admin')
  with check ((select public.current_user_role()) = 'admin');

-- units -----------------------------------------------------------
create policy "units: active users read"
  on public.units for select to authenticated
  using ((select public.current_user_role()) is not null);

create policy "units: active users edit descriptive fields"
  on public.units for update to authenticated
  using ((select public.current_user_role()) is not null)
  with check ((select public.current_user_role()) is not null);
-- No INSERT or DELETE policy: units are created via create_unit() and never deleted.

-- unit_costs (admin only: this is what hides cost and margin from staff) ----
create policy "unit_costs: admins read"
  on public.unit_costs for select to authenticated
  using ((select public.current_user_role()) = 'admin');
-- No write policies: rows are created by create_unit().

-- unit_events (append-only audit trail) ------------------------------------
create policy "unit_events: active users read"
  on public.unit_events for select to authenticated
  using ((select public.current_user_role()) is not null);
-- No write policies: rows are written by the trigger on units.

-- orders ----------------------------------------------------------
create policy "orders: active users read"
  on public.orders for select to authenticated
  using ((select public.current_user_role()) is not null);

create policy "orders: active users create drafts"
  on public.orders for insert to authenticated
  with check (
    (select public.current_user_role()) is not null
    and created_by = (select auth.uid())
  );

create policy "orders: edit customer details while open"
  on public.orders for update to authenticated
  using (
    (select public.current_user_role()) is not null
    and status in ('draft', 'committed')
  )
  with check ((select public.current_user_role()) is not null);
-- No DELETE policy: orders are cancelled, not deleted.

-- order_lines -----------------------------------------------------
create policy "order_lines: active users read"
  on public.order_lines for select to authenticated
  using ((select public.current_user_role()) is not null);
-- No write policies: lines are managed by add_unit_to_order / remove_unit_from_order.

-- payments --------------------------------------------------------
create policy "payments: active users read"
  on public.payments for select to authenticated
  using ((select public.current_user_role()) is not null);

create policy "payments: record against committed or delivered orders"
  on public.payments for insert to authenticated
  with check (
    (select public.current_user_role()) is not null
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.orders o
      where o.id = order_id and o.status in ('committed', 'delivered')
    )
  );
-- No UPDATE or DELETE policy: to correct a payment, add a negative one.

---------------------------------------------------------------------
-- 4. Function permissions: signed-in users only, never anon
---------------------------------------------------------------------
revoke all on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;

revoke all on function public.create_unit(text, text, text, text, integer, integer, text) from public, anon;
grant execute on function public.create_unit(text, text, text, text, integer, integer, text) to authenticated;

revoke all on function public.set_unit_price(uuid, integer) from public, anon;
grant execute on function public.set_unit_price(uuid, integer) to authenticated;

revoke all on function public.add_unit_to_order(uuid, uuid) from public, anon;
grant execute on function public.add_unit_to_order(uuid, uuid) to authenticated;

revoke all on function public.remove_unit_from_order(uuid) from public, anon;
grant execute on function public.remove_unit_from_order(uuid) to authenticated;

revoke all on function public.commit_order(uuid) from public, anon;
grant execute on function public.commit_order(uuid) to authenticated;

revoke all on function public.mark_delivered(uuid) from public, anon;
grant execute on function public.mark_delivered(uuid) to authenticated;

revoke all on function public.cancel_order(uuid) from public, anon;
grant execute on function public.cancel_order(uuid) to authenticated;
