# Mini Ops Architecture

**Document status:** Repository-derived architecture baseline, inspected on 2026-12-17. This document distinguishes implemented behavior from recommendations. It does not assert that a live Supabase project or Vercel deployment has been independently inspected.

The product and user-workflow reference is [`PRD.md`](./PRD.md). The visual and interaction reference is [`DESIGN.md`](./DESIGN.md). Neither reference overrides database authorization or business rules.

## A. System Overview

### Application overview and purpose

Mini Ops is an internal operations application for a fictional furniture clearance business. It tracks individual one-off units and supports stock lookup, draft orders, unit allocation, order commitment/delivery/cancellation, payment ledger entries, and administrator margin reporting.

### Existing architectural philosophy

- **Server-first web application:** Next.js App Router pages render on the server. Forms call server actions; there are no client-side state stores or client components in the inspected application.
- **Database-enforced invariants:** Postgres constraints, row-level security (RLS), column grants, triggers, and stored functions enforce critical data and role rules.
- **Session-aware data access:** Application server code creates cookie-aware Supabase clients using the current request's session. Runtime business operations use the public/anonymous Supabase key plus the user's authenticated session, not the service-role key.
- **One deployable application:** There is no separate API server, worker service, or message broker in the current repository.
- **Schema changes are migration-based:** The repository contains ordered SQL migrations. Project guidance says database changes must use migrations.

### Major subsystems

| Subsystem | Responsibility |
|---|---|
| Next.js App Router | Route rendering, shared layouts, metadata, form submission, redirects and not-found handling |
| `proxy.ts` | Refresh Supabase auth state through request cookies and redirect unauthenticated requests to login |
| Server actions | Parse form input, call Supabase Auth/Data API or Postgres RPCs, revalidate paths, and redirect with feedback |
| `lib/` | Cookie-aware Supabase client, profile lookup, input validation, username mapping, money conversion, and flash redirect helper |
| Supabase Auth | User/password authentication and JWT-backed session |
| Supabase Postgres | Application schema, RLS, table grants, views, database functions, triggers, constraints, and indexes |
| Seed utility | Local/demo Auth users, profiles, and sample stock creation using privileged service-role access |
| GitHub Actions + Vercel | Test/typecheck and production build/deployment on pushes to `main` |

### High-level architecture

```mermaid
flowchart LR
    Browser["Staff or admin browser"]
    Proxy["Next.js proxy.ts<br/>refresh session and redirect"]
    App["Next.js App Router<br/>server components and layouts"]
    Actions["Next.js server actions"]
    SSR["Cookie-aware Supabase SSR client"]
    Auth["Supabase Auth"]
    DB["Supabase Postgres<br/>PostgREST, RPC, RLS, functions"]
    Seed["Local seed script<br/>service-role client"]
    CI["GitHub Actions"]
    Vercel["Vercel deployment"]

    Browser -->|"HTTP page request"| Proxy
    Proxy -->|"getUser with cookies"| Auth
    Proxy -->|"forward request and refreshed cookies"| App
    App -->|"authenticated reads"| SSR
    Actions -->|"authenticated writes or RPC"| SSR
    SSR -->|"Auth calls"| Auth
    SSR -->|"table, view, RPC requests"| DB
    Seed -->|"admin Auth and database operations"| Auth
    Seed -->|"privileged seed writes"| DB
    CI -->|"test, typecheck, production build/deploy"| Vercel
```

The diagram omits generated Next.js Server Action transport details and Supabase's internal infrastructure. Arrows represent logical communication, not a separately deployed service boundary.

## B. Technology Stack

| Area | Technology in repository | Role / rationale evidenced by implementation |
|---|---|---|
| Language | TypeScript, JavaScript, SQL, CSS | TypeScript for application and tests; JavaScript ES modules for the seed utility; SQL for PostgreSQL schema/policies/functions; CSS for global design |
| Web framework | Next.js `^16.0.0` | App Router, server components, server actions, request proxy, redirects, not-found handling, and Vercel build support |
| UI library | React / React DOM `^19.0.0` | Renders server component tree and forms |
| Database | Supabase PostgreSQL | Relational application data, constraints, views, transactions, RLS, stored functions, and triggers |
| Authentication | Supabase Auth | Password sign-in, sign-out, server-side user validation, cookie-backed session |
| Supabase server client | `@supabase/ssr` `^0.6.1` | Builds clients that read/write Next.js request cookies for server rendering and proxy requests |
| Supabase SDK | `@supabase/supabase-js` `^2.50.0` | Used directly by the local seed script with admin Auth APIs |
| Validation | Zod `^3.25.0` | Server-side validation of stock, order, payment, and UUID form input |
| Unit testing | Vitest `^3.0.0` | Tests money conversion and proxy redirect behavior |
| TypeScript tooling | TypeScript `^5.6.0`; `@types/node`, `@types/react`, `@types/react-dom` | Strict type checking and ambient framework types |
| Package/build tooling | npm, `package-lock.json`, Next.js CLI, TypeScript CLI | Dependency installation, local scripts, build, and typecheck |
| CI/CD | GitHub Actions | Runs `npm ci`, unit tests, TypeScript checking, then Vercel production build/deploy |
| Hosting | Vercel | Production deployment target as configured in the workflow |

No separate backend framework, ORM, generated database type package, CSS framework, icon package, component library, browser test framework, or telemetry SDK is present in `package.json`.

## C. System Architecture

### Overall pattern

The application is a **server-rendered Next.js monolith backed by a managed Supabase service**. Next.js owns pages and request orchestration. Supabase Auth owns identity/session issuance. Postgres is both persistence and the authoritative business-rule boundary. The runtime has no independent domain-service process.

### Frontend architecture

- URL paths map to App Router page files under `app/`.
- `app/(app)/` is a route group: its parentheses organize the shared authenticated layout but do not appear in public URLs.
- Pages are async React server components that query Supabase and render HTML.
- Mutations are server actions in page/feature folders. They receive `FormData`, validate it, use a cookie-aware Supabase client, and redirect.
- `components/flash.tsx` is the only shared presentational component found in the app.
- Global styling and current light/dark palette are in `app/globals.css`.
- Client state is not managed by a client-side store. Search/filter state comes from URL query parameters; mutation state is communicated by redirect query parameters.

### Backend architecture

There are no authored REST route handlers or standalone controllers. Responsibilities are split between:

1. **`proxy.ts`:** session refresh and redirect for unauthenticated requests.
2. **Server actions:** form parsing, application-level Zod validation, database/Auth calls, path revalidation, and user feedback.
3. **`lib/`:** common client construction and small utility functions.
4. **Postgres functions/triggers/RLS:** authoritative state transitions, privilege checks, auditing, and row filtering.

### Database architecture

The schema is managed by two migrations under `supabase/migrations/`: initial tables/functions/views/triggers and RLS/grants/policies. Runtime reads and writes go through the Supabase Data API (PostgREST) and RPC interface. Database views use `security_invoker = true`, so they are intended to observe the caller's RLS permissions.

### External services and communication

- **Supabase Auth:** receives session-aware auth calls from the proxy, login/logout actions, profile lookup, and server-side code.
- **Supabase Postgres/Data API:** receives authenticated table/view queries and RPC calls from server actions/pages.
- **Vercel:** hosts the built Next.js application.
- **GitHub Actions:** orchestrates verification and production deployment.
- **No payment processor, email, shipping, analytics, webhook, or MCP integration is evidenced.** Payment “methods” are database ledger categories, not a gateway connection.

### Frontend-to-backend request path

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant Proxy as Next.js proxy
    participant Page as App Router page
    participant Client as Supabase SSR client
    participant Auth as Supabase Auth
    participant DB as Supabase Postgres

    User->>Browser: Open protected route
    Browser->>Proxy: HTTP request with session cookies
    Proxy->>Auth: getUser using request cookies
    Auth-->>Proxy: Authenticated user or no user
    alt No authenticated user and path is not under /login
        Proxy-->>Browser: Redirect to /login
    else Continue
        Proxy->>Page: Forward request and refreshed cookies
        Page->>Client: Create server client and query
        Client->>DB: Authenticated Data API request
        DB->>DB: Apply grants and RLS
        DB-->>Client: Rows or error
        Client-->>Page: Query result
        Page-->>Browser: Rendered HTML
    end
```

This is the logical flow. A page may call `getProfile()` and create its own Supabase client; React `cache()` deduplicates `getProfile()` within the request, not all database queries.

## D. Project Directory Structure

The following is the complete relevant source/configuration tree from the inspected project. Generated directories (`node_modules`, `.next`, `.vercel`) and the local environment file are excluded. The local environment file is not read or documented.

```text
mini-ops/
├── .github/
│   └── workflows/
│       └── deploy.yml
├── app/
│   ├── (app)/
│   │   ├── layout.tsx
│   │   ├── orders/
│   │   │   ├── actions.ts
│   │   │   ├── page.tsx
│   │   │   └── [id]/
│   │   │       └── page.tsx
│   │   ├── reports/
│   │   │   └── page.tsx
│   │   └── stock/
│   │       ├── actions.ts
│   │       └── page.tsx
│   ├── login/
│   │   ├── actions.ts
│   │   └── page.tsx
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   └── flash.tsx
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DESIGN.md
│   └── PRD.md
├── lib/
│   ├── supabase/
│   │   └── server.ts
│   ├── auth.ts
│   ├── flash.ts
│   ├── money.test.ts
│   ├── money.ts
│   ├── types.ts
│   ├── username.ts
│   └── validation.ts
├── scripts/
│   └── seed.mjs
├── supabase/
│   └── migrations/
│       ├── 20261126000000_init_schema.sql
│       └── 20261126000100_rls_policies.sql
├── proxy.test.ts
├── proxy.ts
├── package.json
├── package-lock.json
├── tsconfig.json
├── next-env.d.ts
├── vercel.json
├── .gitignore
├── AGENTS.md
└── README.md
```

The project inventory also contains a local `.env.local`, which is ignored by `.gitignore`; its values are intentionally excluded. `README.md` references `.env.example`, but that file is not present in the inspected tree. No `next.config.*`, `supabase/config.toml`, SQL test directory, route-handler directory, or application image assets were found.

### Important file responsibilities

| File/folder | Responsibility |
|---|---|
| `app/layout.tsx` | Root HTML document, locale, metadata, global stylesheet |
| `app/page.tsx` | Redirect root route to `/stock` |
| `app/(app)/layout.tsx` | Shared operational shell; profile lookup; no-profile message; navigation and sign-out |
| `app/login/*` | Username/password form and Supabase Auth actions |
| `app/(app)/stock/*` | Stock query/filter and unit creation |
| `app/(app)/orders/*` | Order list, detail data queries, draft/order/payment actions |
| `app/(app)/reports/page.tsx` | Stock counts and admin margin report |
| `proxy.ts` | Next.js 16 request proxy for Supabase session refresh and auth redirect |
| `components/flash.tsx` | Page-level success/error message presentation |
| `lib/supabase/server.ts` | Cookie-aware server Supabase client factory |
| `lib/auth.ts` | Cached active-profile lookup and a redirecting `requireProfile()` helper |
| `lib/validation.ts` | Zod form schemas and first-error formatting |
| `lib/money.ts` | Integer pence parse/display helpers |
| `lib/username.ts` | Username to synthetic email mapping for Supabase Auth |
| `lib/types.ts` | Manually maintained role/status/profile TypeScript types |
| `lib/flash.ts` | Redirect helper that places success/error text in the URL |
| `supabase/migrations/` | Database schema, business functions, triggers, grants, and RLS |
| `scripts/seed.mjs` | Privileged local/demo user and stock seeding |
| `.github/workflows/deploy.yml` | GitHub Actions verification and Vercel production deployment |
| `docs/PRD.md` | Product and workflow baseline |
| `docs/DESIGN.md` | Current and proposed visual/interaction guidance |

### Extension guidance

- Add a user-facing route under `app/`, placing related server actions beside that feature. Group routes under `(app)` if they should share the operational shell; the group name does not become part of the URL.
- Add reusable UI only when a pattern is shared; current shared UI lives in `components/`.
- Add validation/helpers in `lib/` when reused or when they represent cross-feature rules.
- Add every schema or policy change as a new timestamped migration. Do not edit an already-applied migration.
- Keep authorization, state transitions, money integrity, and concurrency rules in the database; treat UI checks as affordances rather than security boundaries.
- Add focused tests alongside existing tests or in an established test directory once one exists. Current tests are colocated with the helper or root proxy.

## E. Frontend Architecture

### Entry points and route map

| URL | Source | Behavior |
|---|---|---|
| `/` | `app/page.tsx` | Redirects to `/stock` |
| `/login` | `app/login/page.tsx` | Login form; accepts error query parameter |
| `/stock` | `app/(app)/stock/page.tsx` | Stock search/filter/list and unit creation |
| `/orders` | `app/(app)/orders/page.tsx` | Recent order list and draft creation |
| `/orders/[id]` | `app/(app)/orders/[id]/page.tsx` | Order detail, line management, lifecycle controls, payment history and entry |
| `/reports` | `app/(app)/reports/page.tsx` | Stock status counts and admin margin report |

`app/(app)/layout.tsx` wraps operational routes. `app/layout.tsx` wraps the entire document. The matcher in `proxy.ts` excludes Next static/image assets and `favicon.ico`; other requests pass through the proxy.

### Component hierarchy

```text
RootLayout
├── LoginPage
└── AppLayout
    ├── Header/navigation/profile/sign-out
    └── Route page
        ├── Flash
        ├── Forms
        └── Tables/cards/content
```

Most controls are inline native HTML rather than extracted components. Only `Flash` is a shared presentational component in the inspected tree.

### Rendering, state, and data fetching

- Pages are server components and fetch data directly from Supabase using `createClient()`.
- There are no React client state stores, context providers, or observed `'use client'` components.
- Stock filters/search are URL GET parameters (`q`, `status`). Flash messages use `error` and `ok` query parameters.
- Forms use Next.js Server Actions. Pages re-render after redirects; selected action handlers call `revalidatePath()`.
- `getProfile()` uses `React.cache()` to memoize profile lookup during a request.
- No explicit Next.js cache policy, `fetch` cache configuration, pagination cursor, optimistic update, or background refresh is configured.

### Styling

`app/globals.css` is the single global stylesheet. It defines CSS custom properties for basic light/dark colors, global element styles, header/main, cards, tables, form controls, rows/grids, flashes, badges, and login sizing. There is no CSS module, utility CSS framework, design-token package, or component styling dependency. Future visual changes should follow [`DESIGN.md`](./DESIGN.md), which distinguishes existing values from proposed tokens.

### Forms and UX state

Form submissions pass `FormData` to server actions. Zod schemas normalize/validate inputs server-side. Successful and failed mutations generally redirect with query-message feedback via `go()` or a Next.js redirect. No explicit client loading state or field-level error component is currently present.

### Frontend risks/limitations

- Some page queries ignore Supabase `error` values and substitute empty arrays/default totals. A backend failure can therefore look like an empty state.
- The stock page manually casts nested Supabase results to a local row type; page types are handwritten and are not generated from the database schema.
- No app-level error boundary, loading route, `not-found.tsx`, or global error page is present. Order detail explicitly calls `notFound()` when no order row is returned.
- The operational layout fetches the current user/error but does not use those local variables; profile access is separately performed via `getProfile()`.
- A separate `requireProfile()` helper exists, but the inspected page/actions do not use it as a route guard.

## F. Backend Architecture

### Server structure and request handling

Next.js server processes both page rendering and form mutations. There is no Express/Nest/Fastify service, custom API controller layer, or separate backend deployment.

1. `proxy.ts` runs on matching incoming requests. It creates a Supabase SSR client whose cookie adapter reads/writes `NextRequest` cookies and calls `auth.getUser()`.
2. Unauthenticated requests whose path does not start with `/login` are redirected to `/login`; static/image/favicon requests excluded by the matcher do not pass through this proxy.
3. App Router server components load data and render pages.
4. Server actions parse and validate form input, create a cookie-aware server client, call Auth/PostgREST/RPC, then redirect or revalidate affected paths.
5. Postgres grants and RLS determine the authenticated user's final data access.

The proxy is a session-refresh/redirect layer, **not the final authorization boundary**. Database RLS and function checks are authoritative.

### Server actions and responsibilities

| Action group | Current operation |
|---|---|
| `app/login/actions.ts` | `login`: maps username to synthetic email and calls password sign-in; `logout`: signs out |
| `app/(app)/stock/actions.ts` | Validates stock form and calls `create_unit` RPC |
| `app/(app)/orders/actions.ts` | Creates an order row; calls add/remove/commit/deliver/cancel RPCs; inserts payment rows |

There is no general service or repository abstraction between pages/actions and Supabase. Reuse is limited to the Supabase client, validation helpers, profile lookup, money conversion, and flash redirect helper.

### Business logic placement

- Postgres functions implement unit creation, admin price change, unit allocation/release, order commit, delivery, and cancellation.
- RLS policies and SQL grants constrain table reads/writes and sensitive columns.
- Triggers update unit timestamps and append unit creation/status/price events.
- TypeScript actions validate input and orchestrate work, but should not duplicate state-machine authorization rules.

### Background jobs

No scheduled jobs, queues, workers, or asynchronous job processors exist in the inspected repository. `scripts/seed.mjs` is an explicit command-line utility, not a production worker.

## G. Database Architecture

### Technology and access

Supabase PostgreSQL is the persistence layer. Application traffic reaches it through Supabase's Data API using `@supabase/ssr` clients, and through Postgres RPC for business functions. Schema setup is supplied through SQL migrations; no ORM or generated database client types are present.

### Entities and relationships

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : maps_to
    PROFILES ||--o{ UNITS : creates
    PROFILES ||--o{ ORDERS : creates
    PROFILES ||--o{ PAYMENTS : records
    PROFILES o|--o{ UNIT_EVENTS : acts
    UNITS ||--o| UNIT_COSTS : has_cost
    UNITS ||--o{ UNIT_EVENTS : has_history
    UNITS ||--o{ ORDER_LINES : appears_on
    ORDERS ||--o{ ORDER_LINES : contains
    ORDERS ||--o{ PAYMENTS : receives
```

`AUTH_USERS` is Supabase-managed `auth.users`, not a table created by the public migrations. `order_totals` and `unit_margins` are views, not base tables.

| Entity | Key facts |
|---|---|
| `profiles` | One row per Auth user (`id` FK/PK); username unique; role enum; active flag |
| `units` | One-off inventory unit; generated unique `MO-` SKU; status and integer-pence price; creator/profile FK |
| `unit_costs` | At most one row per unit (`unit_id` primary key/FK); cost and supplier separated for RLS |
| `unit_events` | Append-oriented unit audit events with JSON detail, optional actor, timestamp |
| `orders` | Generated order number; status and customer/contact/address; creator; commitment/delivery timestamps |
| `order_lines` | Unit/order references, integer-pence price snapshot, release timestamp |
| `payments` | Order FK; payment-method enum; nonzero signed pence amount; optional reference and creator |

### Views

- **`order_totals`:** returns order total from unreleased lines and paid total from payment entries. It is defined with `security_invoker = true`.
- **`unit_margins`:** joins sold units, their costs, and unreleased order lines to calculate sold price/cost/margin. It is defined with `security_invoker = true`; staff should get no cost-backed rows because `unit_costs` is admin-readable only.

### Constraints, indexes, and state transitions

- `user_role`: `staff`, `admin`.
- `unit_status`: `in_stock`, `reserved`, `sold`, `written_off`.
- `order_status`: `draft`, `committed`, `delivered`, `cancelled`.
- `payment_method`: `cash`, `card`, `bank_transfer`, `finance`.
- `price_pence` and `cost_pence` are nonnegative integers; payment amount is an integer and must not equal zero.
- Unique indexes protect username, SKU, order number, and one unreleased order line per unit. The last is a partial unique index on `order_lines(unit_id) WHERE released_at IS NULL`.
- Additional indexes: `units(status)`, `unit_events(unit_id, created_at)`, `order_lines(order_id)`, `payments(order_id)`.
- Unit triggers set `updated_at` and append events for creation, status changes, and price changes.
- Order/unit state transitions are implemented through SQL functions. Direct table grants omit status columns; order lines have no authenticated write policy.
- `add_unit_to_order` locks the draft order row, atomically changes a unit from `in_stock` to `reserved`, and captures current price in the order line.
- `commit_order` requires a draft with at least one active line, marks those units sold, and changes the order to committed.
- `remove_unit_from_order` releases a draft line and returns the unit to stock.
- `cancel_order` releases all active lines and returns units to stock; committed cancellation is admin-only; delivered/cancelled orders cannot be cancelled.
- `mark_delivered` only allows committed-to-delivered transition.
- `set_unit_price` is admin-only and only changes a unit currently in stock.

The schema does not define a function or UI flow for writing off stock. Payment amounts are not constrained against the order balance; negative amounts represent refunds.

### RLS and grants

RLS is enabled on all seven public tables: `profiles`, `units`, `unit_costs`, `unit_events`, `orders`, `order_lines`, and `payments`. Policies use `current_user_role()` to identify active staff/admin users.

- Active users can read units, orders, order lines, payments, and unit events. Orders are not restricted to their creator.
- Users can read their own profile; admins can read all profiles.
- Only admins can read unit costs and thereby margin data.
- Authenticated users can insert their own draft orders and payment rows subject to policy conditions.
- Payments can only be inserted for committed/delivered orders and are not updateable/deletable by authenticated users.
- Unit descriptive fields have update grants, but no app editing UI exists.
- Profile full name/role/active updates are granted and policy-protected for admins, but no user-management UI exists.
- Unit creation is via a security-definer function and has no direct table insert policy.
- Function execution is revoked from `public`/`anon` and granted to `authenticated`.

**Important discrepancy:** `create_unit()` checks only that the caller has an active profile, not that the caller is an admin; the current UI shows the cost input to all users. This conflicts with the documented “cost admin-only” intent if that intent includes entry as well as read access. Resolve policy and authorization together; the UI is not a security control.

### Validation and migrations

Validation is layered:

1. Zod schemas in `lib/validation.ts` validate app forms.
2. SQL column types, checks, foreign keys, unique indexes, and function preconditions enforce data integrity.
3. RLS, table grants, and function role checks enforce access.

The two existing migrations are:

1. `20261126000000_init_schema.sql`: enums, tables, indexes, views, triggers, helpers, and business functions.
2. `20261126000100_rls_policies.sql`: RLS enablement, grants, policies, and function execution privileges.

No migration runner configuration, SQL test suite, backup policy, restore runbook, or automated rollback procedure is present in the inspected tree. README instructs operators to apply migrations with Supabase CLI. Future schema changes should be additive migrations; production rollback approach is undocumented.

### Data protection and recovery considerations

`unit_costs` is isolated from public unit details because PostgreSQL RLS applies to rows, not individual columns. Customer contact data is stored in the `orders` table. Retention, deletion, backup frequency, point-in-time recovery, and disaster-recovery objectives are not documented and need operational decisions.

## H. API Architecture

### Application endpoints

No custom `app/api/**/route.ts` or other authored HTTP API endpoint exists. The following are App Router pages, not a separately versioned JSON API:

| Path | Page responsibility |
|---|---|
| `/` | Redirect to `/stock` |
| `/login` | Login form |
| `/stock` | Stock list/search/filter and add-unit form |
| `/orders` | Order list and create-draft form |
| `/orders/[id]` | Order detail and permitted order/payment forms |
| `/reports` | Stock counts and admin margin report |

Mutations are submitted as Next.js Server Actions. Next.js manages their request transport; the repository does not define public JSON request/response schemas or an API versioning scheme.

### Supabase Data API/RPC operations

| Application operation | Supabase operation |
|---|---|
| Sign in / sign out / validate session | Supabase Auth SDK methods `signInWithPassword`, `signOut`, `getUser` |
| Profile lookup | `SELECT` from `profiles` filtered by Auth user ID |
| Stock list | `SELECT` from `units`, with nested `unit_costs`; filter/order/limit |
| Create unit | RPC `create_unit` |
| Create order | `INSERT` into `orders`, then select its ID |
| Order list/detail | `SELECT` from `orders`, `order_lines`, `payments`, and `order_totals` |
| Add/remove unit | RPC `add_unit_to_order` / `remove_unit_from_order` |
| Commit/deliver/cancel | RPC `commit_order` / `mark_delivered` / `cancel_order` |
| Add payment/refund | `INSERT` into `payments` |
| Reports | `SELECT` from `units` and admin-only `unit_margins` |
| Change unit price | Database RPC `set_unit_price` exists, but no current app call site is present |

### Authentication, payloads, and errors

- Runtime calls use the user's Supabase session cookies via the SSR client. Database access is additionally checked by grants, RLS, and functions.
- Server actions accept `FormData`; Zod schemas validate app inputs before database calls.
- There is no API version prefix. Next.js page/action transport is framework-managed; Supabase schema/function changes are migration-managed.
- Auth credential errors are mapped to a generic login message. Other action errors generally become URL query messages rendered by `Flash`; some raw Supabase error messages are exposed to the user.
- There is no standardized JSON error envelope, API response contract, or public API documentation.

## I. Authentication and Security Architecture

### Authentication flow

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant Login as Login server action
    participant SSR as Supabase SSR client
    participant Auth as Supabase Auth
    participant Proxy as Next.js proxy
    participant App as Authenticated layout
    participant DB as Supabase Postgres

    User->>Browser: Submit username and password
    Browser->>Login: Server Action with FormData
    Login->>Login: Trim/lowercase username and map to configured domain
    Login->>SSR: Create cookie-aware client
    SSR->>Auth: signInWithPassword(synthetic email, password)
    alt Credentials accepted
        Auth-->>SSR: User/session
        SSR-->>Browser: Session cookies and redirect to /stock
        Browser->>Proxy: Request /stock with cookies
        Proxy->>Auth: getUser()
        Auth-->>Proxy: Authenticated user
        Proxy->>App: Continue with refreshed cookies
        App->>DB: Query active profile
        DB-->>App: Profile or no active profile
    else Credentials rejected
        Auth-->>Login: Auth error
        Login-->>Browser: Redirect to /login with generic error
    end
```

### Username mapping and sessions

- Staff enter a username; `usernameToEmail()` trims and lowercases it, then appends `NEXT_PUBLIC_LOGIN_DOMAIN` or the default `mini-ops.local`.
- Supabase Auth handles password verification and session tokens.
- `proxy.ts` and `lib/supabase/server.ts` use `@supabase/ssr` cookie adapters.
- `getProfile()` calls `auth.getUser()`, reads profile fields, and returns a profile only when `active` is true.
- Sign-out calls `auth.signOut()` and redirects to `/login`.
- Signup is not implemented in the app. README instructs deployment operators to disable Auth email confirmation and new user registration.

### Authorization model

Authorization is split across layers:

1. The proxy redirects users without a valid Auth user away from non-login paths.
2. The authenticated layout displays operational navigation only when `getProfile()` returns an active profile.
3. UI conditionals hide cost and show committed-order cancellation only to admins.
4. RLS, grants, and RPC role/state checks enforce actual access in Postgres.

Only the database layer should be treated as authoritative. Do not rely on hidden controls or a client-provided role. Current policies give all active users broad access to operational rows, including all orders; ownership restrictions are not implemented.

### Secrets and environment configuration

Variable names referenced in source/docs (no values are included here):

| Variable | Use |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL, used by runtime clients and seed script |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public Supabase key used with authenticated session |
| `NEXT_PUBLIC_LOGIN_DOMAIN` | Synthetic email domain for username mapping; defaults in source |
| `SUPABASE_SERVICE_ROLE_KEY` | Privileged seed-script access only; must not be exposed to browser code |
| `SEED_PASSWORD` | Optional password configured for seeded demo users |
| `VERCEL_TOKEN` | GitHub Actions Vercel CLI authentication |
| `VERCEL_PROJECT_ID` | Vercel project identifier used in workflow |
| `VERCEL_OIDC_TOKEN` | Referenced as the source for `VERCEL_ORG_ID` in the workflow; verify this mapping matches the intended Vercel organization identifier |

`.env.local` is ignored by `.gitignore`. README refers to `.env.example`, but no example file is present in the inspected tree. Do not copy secret values into architecture documentation, client bundles, commits, or logs.

### Security risks and technical debt

- `lib/auth.ts` currently logs profile data and active state, as well as profile query error details; this can place personal/profile information in server logs.
- Some server actions display raw Supabase error messages in URL-backed flash alerts. Review messages for database details before production exposure.
- Authenticated users' ability to create unit cost records via `create_unit()` is inconsistent with the stated admin-only cost requirement.
- Middleware/proxy redirection is not an authorization boundary; SQL RLS/functions must be tested directly.
- There is no rate-limit, brute-force protection configuration, monitoring/alerting, or documented auth incident response in this repository.
- The seed script uses a service-role key and should only be run with deliberate environment selection. It is not part of the production web request path.
- No security integration tests are present in the inspected tree despite the project guidance describing RLS/function testing.

## J. Data Flow

### Stock listing and creation

```mermaid
sequenceDiagram
    actor Staff
    participant Page as Stock server component
    participant SSR as Supabase SSR client
    participant DB as Postgres
    participant Action as createUnit server action

    Staff->>Page: GET /stock?q=...&status=...
    Page->>SSR: Query units and nested unit_costs
    SSR->>DB: Authenticated SELECT
    DB->>DB: Apply grants and RLS
    DB-->>Page: Stock rows and optional error
    Page-->>Staff: Render filters and stock table
    Staff->>Action: Submit unit FormData
    Action->>Action: Zod validation and pounds-to-pence conversion
    Action->>SSR: RPC create_unit(...)
    SSR->>DB: Execute security-definer function
    DB->>DB: Check active profile; insert unit and cost; trigger logs unit creation
    DB-->>Action: Result or error
    Action-->>Staff: Revalidate /stock and redirect with feedback
```

The database function checks for an active profile, not specifically an admin. Cost table RLS hides stored cost reads from staff; that does not prevent staff from supplying cost to the current creation RPC.

### Order, allocation, commitment, and payment

```mermaid
sequenceDiagram
    actor Staff
    participant Page as Orders page
    participant Action as Order server action
    participant SSR as Supabase SSR client
    participant DB as Postgres

    Staff->>Page: Submit customer details
    Page->>Action: createOrder(FormData)
    Action->>Action: Validate with orderSchema
    Action->>SSR: INSERT orders with current Auth user
    SSR->>DB: PostgREST insert
    DB->>DB: Enforce active-user RLS and creator check
    DB-->>Action: New order ID
    Action-->>Staff: Redirect to /orders/{id}
    Staff->>Action: Add available unit
    Action->>Action: Validate order and unit UUIDs
    Action->>SSR: RPC add_unit_to_order
    SSR->>DB: Execute function
    DB->>DB: Lock draft order; reserve in-stock unit; snapshot price; insert line
    DB-->>Action: Success or error
    Staff->>Action: Commit order
    Action->>SSR: RPC commit_order
    SSR->>DB: Execute function
    DB->>DB: Require non-empty draft; mark units sold; mark order committed
    Staff->>Action: Record payment/refund
    Action->>Action: Validate method, order ID, and nonzero amount
    Action->>SSR: INSERT payments
    SSR->>DB: PostgREST insert
    DB->>DB: Enforce active user, creator, and committed/delivered status
    DB-->>Action: Success or error
    Action-->>Staff: Revalidate order pages and redirect with feedback
```

Payment recording is a ledger insert; there is no payment gateway call. Payment amount is not constrained against order balance. Delivery and cancellation use separate RPC calls and the database state rules described in Section G.

### Reports

The Reports server component queries unit statuses and counts them in application code. It checks the active profile role; only admins query `unit_margins`. The view's `security_invoker` setting and RLS on `unit_costs` are intended to protect direct reads as well as the UI.

## K. Third-Party Integrations

| Integration | Existing use | Communication path | Not present |
|---|---|---|---|
| Supabase Auth | Password sign-in/out, user validation, auth admin for seed script | `@supabase/ssr` in Next server/proxy; `@supabase/supabase-js` for privileged seed utility | No social/SSO provider configuration in this repository |
| Supabase Postgres/Data API | Operational records, views, business RPCs, RLS | Supabase client queries and `rpc()` calls over Supabase APIs | No ORM or separately hosted API |
| Vercel | Next.js production hosting/deployment | GitHub Actions Vercel CLI (`pull`, `build`, `deploy`) | No confirmed preview deployment configuration in inspected workflow |
| GitHub Actions | CI/deployment automation | Push to `main` starts workflow | No PR-triggered workflow is defined in `deploy.yml` |

No payment processor, email service, logistics/shipping API, webhooks, analytics service, or MCP integration is present. `cash`, `card`, `bank_transfer`, and `finance` are payment ledger method labels; recording one does not charge a payment instrument.

## L. Error Handling and Logging

### Error handling

- Zod errors are reduced to the first issue by `firstError()`.
- The `go()` helper URL-encodes a message into an `error` or `ok` query parameter and uses Next.js redirect.
- Login errors are intentionally generic.
- Most RPC/insert errors in actions return to a related page with an error message.
- Invalid UUIDs return a generic “Invalid request.”
- Missing order detail uses Next.js `notFound()`.
- Some read queries ignore returned `error` values and default to `[]`, zero totals, or null data. This can disguise infrastructure or authorization errors as empty content.
- There is no shared typed error model, global error boundary, structured error response, or retry policy.

### Logging and observability

- Logging is limited to `console.log`/`console.error` in `lib/auth.ts` and the seed script.
- No structured logger, error-reporting SDK, tracing, metrics, uptime monitoring, or alerting configuration is present.
- Runtime logs are expected to be available through the hosting environment, but retention/access policies are not documented.
- The profile lookup currently logs profile data and status details; remove or redact sensitive data before treating logs as production-safe.

### Debugging guidance

- Reproduce with the relevant route/form and inspect server-side action result and Supabase response.
- For access issues, test as both staff and admin and inspect RLS/function behavior; do not infer authorization solely from rendered UI.
- For state inconsistencies, inspect SQL function preconditions, triggers, and active order-line uniqueness first.
- Never enable verbose logs containing secrets, Auth tokens, or customer data.

## M. Performance and Scalability

### Current behavior and bounds

- Stock query sorts by `created_at DESC` and caps at 200 rows; filters by status and searches title/SKU.
- Draft order unit selector caps in-stock units at 200.
- Orders list sorts by order number and caps at 100; totals are fetched in a subsequent query for those orders.
- Reports reads all visible unit statuses to count them in TypeScript. Admin margin view loads all rows and sorts by margin.
- Order detail loads order lines, payments, totals, and available stock in parallel.
- Schema indexes include status, unit event lookup, order line by order, payment by order, and unique keys. No dedicated title/SKU search index is defined.
- `React.cache()` memoizes `getProfile()` per request. No cross-request data caching or explicit revalidation strategy is configured beyond action `revalidatePath()` calls.

### Likely bottlenecks

- Status aggregation in application code and unbounded margin rows can grow with inventory history.
- Search uses `ILIKE` with title/SKU OR conditions without dedicated search indexes.
- Static limits without pagination hide records beyond the page cap.
- Additional profile/auth lookups and repeated server-client creation may increase request work; the code has no centralized query layer or performance instrumentation.
- Database reads that silently fall back to empty results can obscure latency/failure symptoms.

### Recommended scaling path (not implemented)

1. Measure real inventory/order volumes and query latency before adding infrastructure.
2. Add cursor pagination and explicit filters for tables/reports as needed.
3. Move status aggregation and report totals into indexed database views/queries if profiling supports it.
4. Add appropriate indexes for actual search patterns and validate query plans.
5. Add monitoring around server action duration, Supabase query latency/errors, and database resource use.
6. Preserve transactional allocation and RLS when optimizing; do not move correctness checks into UI code.

No horizontal application scaling requirements, expected load, latency target, cache policy, or load-test results are recorded.

## N. Testing Architecture

### Current tests

- `lib/money.test.ts`: Vitest tests for parsing GBP amounts to integer pence and formatting pence.
- `proxy.test.ts`: Vitest tests with mocks for Supabase SSR and `next/server`; covers redirects for unauthenticated operational routes and allows `/login`.
- `npm test` runs `vitest run`.
- GitHub Actions runs tests and `npx tsc --noEmit` before the Vercel production build/deploy.

### Coverage gaps

- No integration tests against a local Supabase/Postgres instance are present.
- No SQL tests for RLS, grants, functions, uniqueness/concurrency, views, or triggers are present, although project documentation says these are expected.
- No browser/end-to-end tests, accessibility automation, visual regression tests, or load tests are present.
- No test setup file or explicit Vitest configuration is present.
- The proxy test mocks Next/Supabase behavior; it does not validate real cookie/session integration.

### Recommended test layers

- Keep fast unit tests for pure helpers and input schemas.
- Add database integration tests for RLS and business functions using a local Supabase/Postgres environment, particularly staff/admin read/write boundaries and competing unit allocations.
- Add a small number of E2E journeys for sign-in, stock search, draft order, payment entry, and role-based report visibility once stable test environments exist.
- Add accessibility checks for keyboard navigation, form labeling, status/alert announcements, and contrast for both themes.

These are recommendations; no new tests or infrastructure are implemented by this architecture document.

## O. Deployment Architecture

### Build and production deployment

The current `.github/workflows/deploy.yml` is triggered by `push` to `main`:

1. Runs on Ubuntu.
2. Checks out source and sets up Node.js 20 with npm cache.
3. Runs `npm ci`.
4. Runs `npm test`.
5. Runs `npx tsc --noEmit`.
6. Installs the global Vercel CLI.
7. Pulls production environment configuration with `vercel pull`.
8. Runs `vercel build --prod`.
9. Deploys the prebuilt production output with `vercel deploy --prebuilt --prod`.

`package.json` also provides `next build` and `next start`, but the checked-in production workflow uses Vercel CLI build/deploy. `vercel.json` sets `git.deploymentEnabled` to false.

README states every pull request receives a preview URL, but the inspected workflow only defines a `main` push production deployment. Preview setup may exist outside the repository; it is not established by the code inspected here.

### Environments and secrets

- Local development uses `.env.local` per README; `.gitignore` excludes `.env*` except `.env.example`.
- Vercel environment configuration is pulled by the CI workflow, but separate development/staging/production matrix definitions are not present.
- Vercel token/project/organization values are supplied via GitHub secrets. No secret values belong in this document.
- The workflow maps the secret named `VERCEL_OIDC_TOKEN` into `VERCEL_ORG_ID`; confirm this is intentional because the names imply different credential concepts.

### Database deployment and rollback

README documents Supabase project linking and applying migrations via Supabase CLI. Database migrations are not applied by the checked-in deployment workflow. The repository contains no automated migration test, deployment gate, or rollback script.

No staging database setup, migration rollback plan, point-in-time recovery policy, or deployment rollback runbook is documented. Vercel can deploy prior application builds, but compatibility between an old app version and a forward-applied database migration must be planned separately.

### Deployment flow

```mermaid
flowchart TD
    Push["Push to main"]
    Workflow["GitHub Actions deploy workflow"]
    Install["npm ci"]
    Verify["npm test and tsc --noEmit"]
    Pull["Vercel pull production environment"]
    Build["vercel build --prod"]
    Deploy["vercel deploy --prebuilt --prod"]
    App["Vercel-hosted Next.js app"]
    Supabase["Supabase Auth and Postgres"]
    Migrations["Operator applies Supabase migrations"]

    Push --> Workflow --> Install --> Verify --> Pull --> Build --> Deploy --> App
    App --> Supabase
    Migrations --> Supabase
```

The migration step is shown separately because the current workflow does not execute it.

## P. Architectural Decisions

### ADR status

No formal Architecture Decision Record files exist in the inspected repository. The entries below are **inferred decisions** from current code, migration comments, README, and `AGENTS.md`; they are not a claim that a formal review or alternatives assessment was recorded. Alternatives are explicitly marked as undocumented.

#### ADR-001 — Keep business invariants in Postgres

- **Decision observed:** State transitions, unit claiming, role checks for sensitive operations, audit triggers, and integrity constraints live in SQL functions/constraints/RLS.
- **Context:** A unit must not be attached to multiple active order lines; status changes and cost access must remain enforceable beyond a particular UI.
- **Alternatives considered:** Not documented. A UI-only or application-service-only validation approach would not provide the same database-level invariant under concurrent requests.
- **Consequences:** Correctness is centralized in the database and shared by all clients; SQL behavior needs strong tests and migration discipline; business logic is split between TypeScript orchestration and SQL.

#### ADR-002 — Separate costs from unit descriptions

- **Decision observed:** `unit_costs` is a separate one-to-one table rather than cost columns on `units`.
- **Context:** PostgreSQL RLS policies apply to rows, not individual columns, and staff must not read cost/margin.
- **Alternatives considered:** Not documented. A single table would require a different column-privilege/view strategy.
- **Consequences:** Admin-only row policy can protect cost reads and margin view; unit creation must coordinate writes to both tables; current `create_unit()` still permits active staff to supply cost, which requires a product/security decision.

#### ADR-003 — Use Supabase Auth with username-to-email mapping

- **Decision observed:** Staff enter usernames; the app maps each username to a configured synthetic email domain before calling Supabase password auth.
- **Context:** Supabase password sign-in expects an email/phone identifier, while the product exposes username login.
- **Alternatives considered:** Not documented. Direct email login or a custom auth provider are not implemented.
- **Consequences:** Login domain must be configured consistently with account provisioning/seed scripts; username normalization must remain consistent; no public signup flow is provided.

#### ADR-004 — Use Next.js server components and actions without a separate API service

- **Decision observed:** Pages read data in server components; server actions perform writes; no dedicated API service exists.
- **Context:** The product is a small internal workflow application deployed as a Next.js app with Supabase.
- **Alternatives considered:** Not documented. A separate service/API is not present.
- **Consequences:** Fewer deployable components and direct server-side session use; data-access logic is currently distributed across pages/actions; external clients cannot use a documented app API.

#### ADR-005 — Store money as integer pence

- **Decision observed:** Money is represented as integer pence in TypeScript and SQL, converted only at form/display boundaries.
- **Context:** Avoid decimal/floating-point rounding in prices, costs, and payment entries.
- **Alternatives considered:** Not documented. Decimal or floating-point storage is explicitly rejected by project guidance.
- **Consequences:** Arithmetic remains exact for the supported GBP workflow; currency is currently hard-coded and no multi-currency model exists.

## Q. Future Architecture Improvements

The items below are recommendations, not current architecture.

### Security and integrity

- Resolve who may create stock and submit cost; align UI, `create_unit()` role checks, product requirements, and database tests.
- Add SQL integration tests for RLS/grants/views/functions and concurrent unit allocation. Test direct Data API access as staff and admin, not only UI rendering.
- Remove/redact profile/customer data from logs and avoid exposing raw database errors to users.
- Confirm function ownership/security-definer permissions and keep `search_path = ''`, explicit role checks, and anon revocations on future sensitive functions.
- Confirm whether active users should be able to read every order or only their own/assigned orders.

### Maintainability

- Generate typed database definitions from the Supabase schema, or establish a tested type-sync process, to reduce drift between SQL and handwritten TypeScript row shapes.
- Add a small typed data-access layer only where repeated query/error logic emerges; avoid an abstraction that merely forwards Supabase calls.
- Standardize error handling so failed reads are not rendered as empty data and user-facing errors do not leak internals.
- Add structured, privacy-safe logs and basic monitoring before production operations depend on the app.
- Add `.env.example` because README references it and document required variables without values.

### Scalability and operations

- Add pagination and server-side aggregations when measured row counts exceed existing hard limits.
- Add search indexes based on query plans and observed stock data volume.
- Define environment separation, migration rollout/rollback compatibility, backups, restore drills, and recovery objectives.
- Reconcile the documented PR preview process with the current `main`-only workflow and disabled Vercel Git deployment.
- Verify the Vercel organization secret mapping in the deployment workflow.

### Simplification opportunities

- Remove unused or redundant profile/auth lookup code after confirming intended access behavior.
- Keep architecture server-first; do not add a client store, component framework, queue, microservice, or API versioning layer without a concrete requirement.
- Keep payment types as internal ledger records unless a real payment-provider integration is explicitly introduced.

### Unresolved architecture questions

1. Is Supabase/Vercel configuration identical across local, preview, and production environments? Where is preview deployment provisioned?
2. What is the approved data-retention, backup, restore, and disaster-recovery policy?
3. Should app users read all orders or only orders they created/are assigned to?
4. Should staff be allowed to create stock and submit cost data?
5. How should the application handle Supabase read failures, auth outages, and transient network errors?
6. What inventory/order scale and request latency must be supported?
7. Are SQL tests expected to run against local Supabase in CI, and what tool/environment will own them?
8. Should the app expose any supported external API, or are all consumers expected to use the web UI?
9. Is the current `VERCEL_ORG_ID` secret mapping intentional?

## Guidance for Future Developers and AI Coding Agents

1. Read `AGENTS.md`, `docs/PRD.md`, `docs/DESIGN.md`, and this document before changing product flows or data access.
2. Determine whether a requirement changes UI, server action, database policy/function, or all three. For permission/state changes, update and test the database layer first.
3. Never trust hidden controls or client-supplied role fields. Derive identity from Supabase Auth and enforce access through RLS/function checks.
4. Preserve integer-pence arithmetic and order-line price snapshots.
5. For schema changes, add a new migration with RLS/grants in scope; do not edit an applied migration or create an unprotected table.
6. Keep service-role credentials out of runtime user-facing code and browser bundles. Use them only for explicitly controlled administrative utilities.
7. Add focused tests for new behavior. For database behavior, test actual RLS and SQL functions; mocked UI tests alone cannot establish database security.
8. Handle Supabase errors explicitly. Do not silently convert failures into empty success-shaped screens.
9. Use existing Next.js server components/actions and current dependency patterns unless a concrete need justifies a new architectural dependency.
10. Update this document when the system boundaries, integrations, schema ownership, auth model, or deployment process materially change.
