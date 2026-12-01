# Mini Ops

A small internal ops app for a fictional furniture clearance shop. Every item is a one-off, tracked unit by unit, with orders, payments and role-based access enforced by Postgres row-level security.

**Stack:** Next.js (App Router, server components and server actions), React, TypeScript, Supabase (Postgres, Auth, RLS), Zod, Vitest, GitHub Actions, Vercel.

Read [AGENTS.md](./AGENTS.md) for the business rules and working rules.

## What it shows

- **Stock:** one-off units with SKU, price and history. Admins also see cost.
- **Orders:** draft, add units, commit, take payments, deliver, cancel. A unit can never be sold twice (enforced in the database).
- **Reports:** margin per sold unit, admins only.
- **Security:** RLS on every table, cost hidden from staff, status changes only through database functions.

## Run it

1. Create a Supabase project (London region if you like). In **Authentication > Providers > Email**, turn off "Confirm email", and in **Authentication > Sign In / Providers** turn off new user sign-ups.
2. Apply the migrations:
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```
3. Configure and install:
   ```bash
   cp .env.example .env.local   # fill in the URL, anon key and service-role key
   npm install
   ```
4. Create demo users and sample stock, then start the app:
   ```bash
   npm run seed
   npm run dev
   ```
5. Open http://localhost:3000 and sign in as `admin` (admin) or `sam` (staff). The password is `SEED_PASSWORD` from `.env.local` (default `MiniOps-demo-1`).

Try signing in as both users and compare: staff see no cost column and an empty margin report; admins see both.

## Deploy

Import the repo into Vercel, add the two `NEXT_PUBLIC_*` variables, and every pull request gets a preview URL. Do **not** add the service-role key to Vercel.

## Scripts

`npm run dev`, `npm run typecheck`, `npm test`, `npm run build`, `npm run seed`
