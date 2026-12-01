# AGENTS.md

Read this first. It explains what Mini Ops is, the business rules the code must respect, the stack, and how we work. If you change any of these, update this file in the same pull request.

## What this is

Mini Ops is a small internal operations app for a fictional furniture clearance shop ("Mini Furniture Outlet"). It is a portfolio project modelled on a real multi-site clearance retailer's workflow. It contains no real company data.

Almost every item is a one-off, so stock is tracked **unit by unit**. Each unit has its own SKU, price, cost and history.

## Business rules (do not break these)

1. **Money is integer pence.** Never floats, never decimals. `£12.50` is `1250`. Format to pounds only at the display edge, in one helper (`lib/money.ts`).
2. **One unit, one live order line.** A unit can never be sold twice. The database enforces this (partial unique index on `order_lines`); application code must not be the only guard.
3. **Cost and margin are admin-only.** Cost lives in `unit_costs`, which only admins can read. Staff never see cost or margin, in the UI or the API.
4. **Status changes go through database functions only.** Units and orders change status via `add_unit_to_order`, `remove_unit_from_order`, `commit_order`, `mark_delivered`, `cancel_order`. Never `update ... set status` from app code. Column grants block it anyway.
5. **History is append-only.** `unit_events` (audit trail) and `payments` (ledger) are never updated or deleted. To correct a payment, add a negative one. Orders are cancelled, not deleted.
6. **Price on a line is a snapshot.** `order_lines.price_pence` is the price at the time of sale. Changing a unit's price later must not alter past orders.
7. **Roles:** `staff` do day-to-day work (stock, orders, payments). `admin` can also see cost and margin, change prices, cancel committed orders and manage users. Users are created only by an admin, server-side.

## Stack

| Concern | Choice |
| --- | --- |
| Code | GitHub, single source of truth, all changes via pull request to `main` |
| App | Next.js (App Router), React, TypeScript. Server components and server actions. No separate API server |
| Hosting | Vercel. Every pull request gets a preview URL |
| Database | Supabase Postgres (London region) |
| Auth | Supabase Auth. Staff sign in with a **username**; internally mapped to `username@<NEXT_PUBLIC_LOGIN_DOMAIN>` |
| Validation | Zod, on every server action input |
| Tests | Vitest for unit tests, SQL tests for RLS and database functions |
| CI | GitHub Actions: typecheck, unit tests and build on every pull request (migration test and lint are still to add) |
| Jobs | GitHub Actions scheduled workflows (e.g. nightly reconciliation) |

## Repo layout

```
app/                    Screens (server components) and server actions
lib/                    Shared code: money.ts, Supabase client, auth helper, Zod schemas
proxy.ts                Refreshes the Supabase session and redirects signed-out visitors (middleware.ts on Next 15)
supabase/migrations/    SQL migrations. The ONLY way the database changes
supabase/tests/         SQL tests (RLS and functions)
scripts/                Node workers used by scheduled jobs
docs/decisions/         Short decision records (one file per decision)
.github/workflows/      CI and scheduled jobs
```

## Working rules

- **Every change is a pull request** to `main`. No direct pushes. Keep pull requests small and named for what they do.
- **Schema changes are migrations.** Never edit the database by hand or edit a migration that has already been merged. Add a new one. Filenames are `YYYYMMDDHHMMSS_description.sql`.
- **Every new table gets RLS in the same migration.** Enable RLS, add explicit policies, and grant only the privileges needed. No table ships without it.
- **Service-role key is server-only.** Never import it into client components or expose it with `NEXT_PUBLIC_`. Use it only for creating users and background jobs.
- **Validate on the server.** Browser checks are for convenience. Every server action validates input with Zod and relies on RLS for authorisation.
- **No secrets in the repo.** Use `.env.local` locally and Vercel / GitHub secrets elsewhere. Keep `.env.example` current.
- **Write a test with the change.** Business rules (pence maths, double-sell prevention, role access) must have tests.
- **Write a decision record** in `docs/decisions/` when you make a choice someone might later question (for example, why cost is a separate table).

## Security checklist for every pull request

- [ ] New tables have RLS enabled and explicit policies
- [ ] No policy uses `using (true)` unless the data is genuinely public
- [ ] New `security definer` functions set `search_path = ''`, check the caller's role, and revoke execute from `anon`
- [ ] No cost or margin data reachable by staff
- [ ] No service-role key in client code

## Commands

```bash
npm run dev          # local app
npm run typecheck    # tsc --noEmit
npm test             # unit tests
npm run seed         # demo users and sample stock (needs .env.local)
npm run build
npx supabase start   # local database
npx supabase db reset  # re-apply all migrations and seed data
```

## Definition of done

Typecheck, tests and build pass in CI, migrations apply cleanly from scratch, RLS has been checked as both a staff and an admin user on the preview URL, and this file and the README still match reality.
