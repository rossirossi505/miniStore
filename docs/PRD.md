# Product Requirements Document — Mini Ops

**Document status:** Existing-product baseline, derived from the repository as inspected on 2026-12-16. This document describes implemented behavior and explicitly labels unverified or proposed items; it is not evidence that every described behavior has been validated against a live Supabase project.

## Project Overview

Mini Ops is an internal operations web application for a fictional furniture clearance shop. Its central model is individual, one-off furniture units rather than bulk quantities. Staff use it to inspect stock, create customer orders, reserve and sell units, record payments, and mark orders delivered. Admins have additional access to unit costs and margin reporting, and the database defines additional administrative capabilities.

The application is a Next.js 16 App Router project using React and TypeScript. Pages and mutations use server components and server actions. Supabase provides authentication and a PostgreSQL database; authorization is enforced primarily through row-level security (RLS), SQL grants, and database functions. The repository includes two schema/policy migrations, seed data, unit tests, and a GitHub Actions workflow for production deployment.

The product is an internal staff tool/demo, not a public storefront. No customer-facing ordering or payment-processing flow is present.

## Product Vision and Goals

### Established intent

- Track each unique clearance item individually, with its own SKU, price, location, status, and cost record.
- Support an order lifecycle from draft through commitment and delivery, while preventing a unit from being claimed by multiple live order lines.
- Record payments and refunds as an append-only ledger.
- Restrict sensitive costs and margins to admins.
- Keep core financial and state-transition rules in the database, not solely in application code.
- Provide an approachable portfolio demonstration of internal retail operations.

### Success outcomes evidenced by the product

- Staff can answer whether a unit is available and view its selling price.
- Staff can create and progress an order and record payments.
- Admins can view cost and margin data unavailable to staff.
- A unit cannot be sold twice through concurrent or repeated order actions.

No product analytics, adoption targets, service-level objectives, or business KPIs are specified in the repository.

## Problem Statement

A clearance retailer handling mostly unique items needs a reliable way to know what each item is, where it is, whether it is available, and whether it has been sold. Orders must preserve the selling price at the time of sale, and payment history must remain auditable. Cost and margin information must not be available to ordinary staff. Mini Ops addresses these needs through a unit-level inventory model, order workflow, payment ledger, and database-backed controls.

The repository does not establish a detailed account of existing manual processes, user-research findings, operational pain measurements, or integration requirements beyond Supabase.

## Target Users and User Personas

The personas below are inferred from the implemented roles and workflows, not from user research.

### Store staff

- Signs in using a username and password.
- Handles day-to-day stock and order work.
- Can view stock, create units through the current UI, create and manage orders, and record payments, subject to database rules.
- Must not read cost or margin data.

### Admin

- Performs staff workflows.
- Can access cost/margin data.
- The database also permits admins to change prices and update profile roles/active status; these controls are not exposed as application screens in the inspected code.
- The repository describes user creation as server-side/admin-managed, but there is no user-management UI or dedicated user-creation application flow in the inspected app.

### Customer (indirect participant)

- Customer name, phone, email, and delivery address are captured on an order.
- No customer account, direct application access, or customer self-service workflow exists in the inspected code.

## User Roles and Permissions

The `profiles` table associates a Supabase Auth user with a username, full name, `staff`/`admin` role, and active flag. The database helper `current_user_role()` returns no role for a missing or inactive profile. Application profile lookup similarly returns `null` for an inactive profile.

| Capability | Staff | Admin | Evidence / qualification |
|---|---:|---:|---|
| Sign in / sign out | Yes | Yes | Supabase password auth; username is mapped to an email address |
| Read stock and status counts | Yes | Yes | RLS permits active profiles |
| Read unit costs and margin rows | No | Yes | `unit_costs` RLS policy and admin-only UI rendering |
| Create a stock unit using the UI | Yes, as currently implemented | Yes | Form is shown without a role check; `create_unit()` permits any active role |
| Edit unit description/category/location/title | Database grant exists | Database grant exists | No editing UI is present |
| Change an in-stock unit's price | No | Database function permits | `set_unit_price()` is admin-only; no UI calls it |
| Read/create orders | Yes | Yes | RLS permits active profiles |
| Add/remove units on a draft order | Yes | Yes | Database functions require an active profile and draft state |
| Commit a non-empty draft | Yes | Yes | Database function requires an active profile |
| Record payment/refund | Yes | Yes | UI and RLS allow nonzero payment entries on committed/delivered orders |
| Mark committed order delivered | Yes | Yes | Database function requires an active profile |
| Cancel draft order | Yes | Yes | Database function allows active profiles |
| Cancel committed order | No | Yes | Database function enforces admin-only cancellation |
| Update profile full name, role, or active status | No | Database grant/policy permit | No profile-management UI is present |
| Create Auth users | Not from the app UI | Not from the app UI | Seed script uses service-role credentials; runtime user creation is not implemented |

Database enforcement is authoritative. UI visibility is not the sole security boundary. The current stock form exposes a cost input to staff even though staff cannot read stored cost rows; the database function allows any active profile to submit cost at unit creation. Whether this is intended is an open product/security decision.

## Core Features and Functionality

1. **Authentication and access control:** username/password sign-in, session refresh, sign-out, active-profile lookup, and redirect of unauthenticated non-login requests to `/login`.
2. **Unit-level stock:** generated SKU, descriptive attributes, location, selling price, stock status, cost/supplier record, status filtering, and title/SKU search.
3. **Order processing:** draft order creation with customer details, adding/removing available units, order commitment, delivery marking, and cancellation subject to role/state rules.
4. **Payments:** append-only payment entries for committed or delivered orders, supporting cash, card, bank transfer, finance, and negative amounts for refunds.
5. **Reporting:** unit counts by status for active users; per-unit sold price, cost, and margin reporting for admins.
6. **Audit/financial integrity:** unit events are generated for creation and unit status/price changes; order line prices are snapshots; payment records are append-only; unique database index prevents multiple active order lines for one unit.

## Detailed Functional Requirements

The following IDs describe current product behavior, not an assertion that all conditions have independent automated tests.

### Authentication and sessions

- **FR-01:** The login form accepts a username and password and submits to a server action.
- **FR-02:** The username is trimmed, lowercased, and mapped to an email at `NEXT_PUBLIC_LOGIN_DOMAIN`; absent configuration falls back to `mini-ops.local`.
- **FR-03:** Invalid credentials return the user to `/login` with a generic “Invalid username or password” message. A successful sign-in redirects to `/stock`.
- **FR-04:** Signing out calls Supabase Auth sign-out and redirects to `/login`.
- **FR-05:** The Next.js proxy calls Supabase `getUser()` to refresh/validate the session and redirects unauthenticated requests outside paths beginning `/login` to `/login`, clearing the query string in the redirect.
- **FR-06:** A signed-in user without an active application profile sees a “No active profile” message and a sign-out control in the authenticated layout.
- **FR-07:** New-user sign-up is intended to be disabled in Supabase configuration per README guidance. This is a deployment prerequisite, not enforced by an application signup page.

### Stock

- **FR-08:** The stock view lists SKU, title, category, location, status, and selling price. Admins also see cost when a related cost row is available.
- **FR-09:** Stock can be filtered by the statuses `in_stock`, `reserved`, `sold`, and `written_off`.
- **FR-10:** Search matches title or SKU. The page limits the query to the newest 200 units.
- **FR-11:** An active user can submit title, description, category, location, selling price, cost, and supplier to create a unit. Server-side Zod validation checks required title and nonnegative money inputs. The database creates the unit, cost record, and creation audit event in one function call.
- **FR-12:** Unit SKUs are generated with the `MO-` prefix and a database sequence beginning at 1000.
- **FR-13:** Price and cost are stored as nonnegative integer pence. Form values are parsed without floating-point arithmetic; values with more than two decimal places are invalid.
- **FR-14:** The database exposes an admin-only function for changing the price of an in-stock unit. No corresponding control is present in the current UI.
- **FR-15:** The database grants active users updates to descriptive unit fields, but the inspected application has no unit-editing UI.
- **FR-16:** Unit events record unit creation and changes to status or price. The current UI does not expose event history.

### Orders

- **FR-17:** The orders page lists up to 100 newest/highest order numbers with customer name, status, total, paid amount, and an order detail link.
- **FR-18:** An active user can create a draft order with required customer name and optional phone, email, and delivery address. Server-side validation enforces configured length limits and validates a nonblank email.
- **FR-19:** A draft order can include only units currently in stock. Adding a unit atomically changes it to `reserved` and creates a line with a snapshot of its current price.
- **FR-20:** A database partial unique index allows a unit to appear on at most one unreleased order line.
- **FR-21:** A line can be removed only while its order is a draft. Removal releases the line and returns the unit to `in_stock`.
- **FR-22:** A draft can be committed only if it has at least one active line. Commitment changes the order to `committed` and its active units to `sold`.
- **FR-23:** A committed order can be marked delivered, changing its status to `delivered`.
- **FR-24:** A draft can be cancelled by an active user. A committed order can be cancelled only by an admin. Cancellation is not available after delivery or after prior cancellation; active lines are released and units returned to stock.
- **FR-25:** The detail page shows the customer/contact information, active order lines and snapshotted prices, order total, paid amount, balance, payment history, and status-appropriate controls.
- **FR-26:** Orders are not deleted through the application/database policy model. Cancellation is the supported lifecycle action.
- **FR-27:** Although the database permits certain customer-detail updates, the current UI has no order-editing controls.

### Payments and reports

- **FR-28:** A committed or delivered order accepts a payment record with a method of cash, card, bank transfer, or finance; a nonzero amount; and optional reference.
- **FR-29:** Negative payment amounts are supported as refunds. Payments are append-only: corrections are represented by another entry rather than update/delete.
- **FR-30:** The database checks that the inserting user is active, is recorded as the creator, and that the order is committed or delivered.
- **FR-31:** The reports page shows counts for all four unit statuses to active users.
- **FR-32:** Admins can view sold-unit revenue, cost, margin totals, and per-unit rows ordered by margin descending. Staff see an explanatory restricted-access message instead.

## User Journeys and Workflows

### Sign in

1. User opens an application route.
2. If not authenticated and the path is not under `/login`, proxy redirects to `/login`.
3. User submits username and password.
4. On success, the app redirects to stock; on failure, it displays a generic login error.
5. If authenticated but lacking an active profile, the user sees the inactive/missing-profile page and can sign out.

### Add and sell stock

1. An active user opens Stock and enters unit details, price, and cost.
2. The server validates form data and calls `create_unit()`.
3. The database creates unit and cost data and logs a creation event.
4. An active user creates a draft order and enters customer details.
5. The user adds an in-stock unit; a database function reserves it and snapshots its price.
6. The user commits a nonempty order; the order becomes committed and its units become sold.
7. Staff records one or more payment/refund entries as appropriate.
8. A user marks the committed order delivered. A committed order may instead be cancelled by an admin.

### Inspect business reporting

1. An active user opens Reports and sees counts by stock status.
2. An admin additionally sees sold-unit revenue, cost, and margin.
3. A staff member sees a message that margin is admin-only.

## UI/UX Requirements

### Current UI characteristics

- English (UK) document language and `en-GB` date display; money is formatted in pounds and pence.
- Shared header offers Stock, Orders, Reports, signed-in name/role, and Sign out.
- Server-rendered pages use plain forms, semantic labels, tables, and action buttons.
- Search/filter is a GET form; mutations use Next.js server actions.
- Status feedback is shown through success/error flash messages in query parameters.
- CSS uses a restrained neutral palette with green accent and red danger styling; it adapts colors to `prefers-color-scheme: dark`.
- Forms use responsive grid/flex rules. No dedicated component library or client-side state framework is present.

### UX behaviors and gaps

- Empty stock, orders, order lines, payment history, and margin result states have explanatory text.
- No pagination controls are present despite stock/orders query limits.
- No confirmation dialog is implemented for commit, delivery, cancellation, or payment entry.
- No explicit loading, pending, or disabled state is defined for form submissions.
- Tables have no evidenced narrow-screen overflow treatment; responsive behavior should be verified.
- The login page contains a visible version string (“vesron: 1.1.5”) whose product meaning is unclear.
- Accessibility beyond basic labels, semantic HTML, and keyboard-native controls has not been audited.

## Technical Requirements

- **Framework:** Next.js `^16.0.0`, App Router, React/React DOM `^19.0.0`, TypeScript with strict mode and ES2022 target.
- **Server behavior:** server components for pages/layouts; server actions for mutations; Next.js 16 `proxy.ts` for session refresh and unauthenticated redirects.
- **Backend:** Supabase Postgres/Auth through `@supabase/ssr` for cookie-aware server clients and `@supabase/supabase-js` for the seed utility.
- **Validation:** Zod schemas validate unit, order, payment, and UUID inputs on the server.
- **Money:** integer pence in application/database; parsing and display helpers in `lib/money.ts`.
- **Testing:** Vitest unit tests currently cover money conversion and proxy redirect behavior. Repository policy describes SQL tests, but no SQL test files are present in the inspected tree.
- **Node:** package engine requires Node `>=20.9`; deployment workflow selects Node 20.
- **Aliases:** TypeScript maps `@/*` to the project root.
- **No separate REST API** is implemented; server code queries Supabase tables/views and invokes Postgres RPC functions.

## Database Requirements

The two migrations are the source of the schema and access model. Tables and major fields are:

- `profiles`: Auth user ID, unique username, full name, role (`staff`/`admin`), active flag, creation time.
- `units`: UUID, generated unique SKU, title, description, category, location, price in pence, status, creator, timestamps.
- `unit_costs`: one cost/supplier row per unit, separated so RLS can restrict costs.
- `unit_events`: append-only event type, JSON detail, actor, timestamp.
- `orders`: generated order number, lifecycle status, customer/contact/delivery details, creator, timestamps.
- `order_lines`: order/unit references, snapshotted price, optional release timestamp.
- `payments`: order, payment method, signed nonzero integer pence amount, optional reference, creator, timestamp.

Enums: roles `staff`/`admin`; unit states `in_stock`, `reserved`, `sold`, `written_off`; order states `draft`, `committed`, `delivered`, `cancelled`; payment methods `cash`, `card`, `bank_transfer`, `finance`.

Important database constraints and logic:

- Prices and costs are nonnegative integer pence; payment amount cannot be zero.
- A partial unique index on `order_lines(unit_id)` where `released_at IS NULL` prevents multiple live claims.
- `order_totals` calculates active-line total and sum of payments.
- `unit_margins` joins sold units, active order lines, and cost rows.
- Unit triggers update timestamps and append unit creation/status/price events.
- Security-definer functions implement unit creation, price change, unit allocation/release, commit, delivery, and cancellation.
- RLS is enabled on all seven tables. Policies and column/table grants restrict access; cost rows are admin-readable only; order lines and unit costs are not directly writable by application roles.
- State changes are intended to occur through database functions rather than direct status updates.

No database size, retention, backup, recovery, region, or migration rollback requirements are specified. The README suggests London region as a preference, not as a strict constraint.

## API and Integration Requirements

### Supabase

- Runtime configuration references `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Username mapping references `NEXT_PUBLIC_LOGIN_DOMAIN` (defaults to `mini-ops.local`).
- Auth uses Supabase `signInWithPassword`, `signOut`, and `getUser`.
- Data access uses Supabase queries to `profiles`, `units`, `orders`, `order_lines`, `payments`, `order_totals`, and `unit_margins`.
- Business operations use RPC calls to `create_unit`, `add_unit_to_order`, `remove_unit_from_order`, `commit_order`, `mark_delivered`, and `cancel_order`. The `set_unit_price` RPC exists in the schema but is not called by current application UI/code.
- No third-party payment gateway, email, shipping, analytics, or customer CRM integration is evidenced.

### Seed and deployment

- `scripts/seed.mjs` uses `SUPABASE_SERVICE_ROLE_KEY` and optional `SEED_PASSWORD` to ensure demo `admin` and `sam` accounts/profiles and, if no units exist, insert example stock.
- README documents local setup with `.env.example`, but that file is absent from the inspected project tree. `.env.local` exists locally and is intentionally not inspected or documented here.
- GitHub Actions installs dependencies, runs Vitest and TypeScript checking, then builds/deploys production artifacts using Vercel CLI and secrets.
- `vercel.json` disables Vercel Git deployment. The README mentions PR previews, but the inspected workflow only explicitly configures a `main`-branch production deployment; preview deployment configuration is unclear.

## Non-Functional Requirements

### Established

- **Security:** default-deny RLS model; authorization is enforced in Postgres as well as UI; service-role use is intended for local/server-side administrative seeding only.
- **Data integrity:** exact integer arithmetic for money, atomic unit allocation in SQL, immutable payment history, and price snapshots.
- **Maintainability:** schema changes are migration-based; TypeScript strict mode and Zod server validation are configured.
- **Localization:** UK English language and GBP display conventions are used.
- **Testing/deployment:** unit tests and type checking run in deployment workflow before deployment; Vercel handles application build/deploy.

### Unspecified

There are no explicit uptime, latency, throughput, supported-browser, accessibility conformance, data retention, disaster recovery, recovery-point/recovery-time, or support-response targets. These require product/operations decisions before they can be treated as acceptance requirements.

## Security and Privacy Requirements

- All application data should be accessed with the authenticated Supabase session and subject to RLS.
- `unit_costs` is separate from `units`, because row-level security does not provide column-level protection; only admins should read it.
- Service-role credentials must not be exposed in client code or the deployed browser bundle. The seed script is a privileged utility and should run only in a controlled environment.
- Auth user creation is not provided by a public signup flow; README advises disabling signups.
- The app stores customer contact details (name, phone, email, delivery address) and staff profile information. Applicable privacy, retention, deletion, and data-subject processes are not specified.
- Forms use server-side Zod validation. Database policies/functions must remain the final authority for authorization and state integrity.
- `lib/auth.ts` currently writes profile data, active-state information, and profile query errors to server logs. This can expose personal/profile data in logs and is a privacy/security risk to resolve.
- No explicit rate limiting, audit access log for orders/payments, CSRF-specific policy, data export, or operational alerting is evidenced.
- Unit event audit records cover unit creation and unit status/price changes. The schema does not show equivalent audit events for order and payment changes beyond payment rows themselves.

## Performance and Scalability

Known implementation bounds:

- Stock listing is capped at 200 rows and order listing at 100; neither has user-facing pagination.
- Draft-order available-unit selector is capped at 200 units.
- Stock search uses title/SKU matching; the query sanitizes several PostgREST filter punctuation characters.
- Reports load all visible unit statuses for counts and, for admins, all rows in `unit_margins`; no date filters, pagination, or aggregation API is present.
- Orders page obtains totals for the returned order IDs in a separate query.

No expected inventory volume, concurrent-user count, report-size limit, latency target, caching policy, or load-test evidence is specified. Performance suitability beyond the current demo-scale limits is unknown.

## Error Handling

- Form validation reports the first Zod issue through a redirect with an encoded query-string message.
- Supabase RPC or insert errors are generally surfaced as flash messages on the relevant page.
- Invalid UUID inputs are rejected with a generic “Invalid request” message.
- A missing order produces a Next.js not-found response.
- Login errors intentionally use a generic credential message.
- Query failures are not handled consistently: several read queries ignore errors and render empty/default data; this can make a backend failure resemble an empty dataset.
- The authenticated layout fetches the user and an error value but does not use either to present an explicit auth error. Error/empty-state behavior should be clarified where failed reads can be mistaken for successful empty results.
- Logging behavior in profile lookup is described under Security and Privacy Requirements.

## Constraints and Dependencies

- Requires Node.js 20.9+ and npm dependencies in the lockfile.
- Requires a configured Supabase project with the included migrations applied, Auth enabled, and appropriate environment variables.
- README instructs operators to disable email confirmation and new-user signups.
- Vercel is the deployment target in the documented workflow; GitHub Actions requires Vercel and repository secrets.
- Existing core workflows depend on database function definitions, grants, RLS policies, generated identifiers, and triggers being deployed consistently.
- The product is currently English/GBP-specific.
- The repository describes a fictional business and demo credentials/data; those seed values are not production identity or customer requirements.

## Known Limitations

- No application UI exists for managing staff profiles/users, changing unit prices, editing stock descriptions, or viewing unit-event history, even though database capabilities/policies exist for some of these.
- No pagination is exposed for capped stock/order/available-unit results.
- No customer-facing portal, online checkout, payment gateway, delivery scheduling, inventory import/export, or multi-location administration UI is present.
- No order or payment update/delete interface exists; payment correction is through another signed ledger entry.
- Current UI shows the stock-creation cost field to staff, and the database `create_unit()` permits any active profile to supply the cost. This differs from a strict interpretation of “cost is admin-only” and must be explicitly resolved.
- Admin-only cancellation of a committed order is enforced in SQL and reflected in the detail-page control.
- Staff are told margin is admin-only, rather than seeing an empty report; this differs from the README wording that says staff see an empty margin report.
- `set_unit_price()` and profile update grants are not represented by user-facing flows.
- The README refers to `.env.example`, but no such file is present in the inspected tree.
- No SQL test suite, lint configuration, or explicit PR-check workflow is present in the inspected project structure. The deployment workflow runs tests/typecheck on pushes to `main`.
- App read paths can default to empty data when Supabase returns an error, masking availability or configuration failures.
- The proxy allows any path whose pathname starts with `/login`, not only the exact `/login` route; whether this is intentional is unknown.

## Risks and Open Questions

1. **Cost handling:** Should staff be allowed to create stock and submit its cost, or should unit creation (or at least cost entry) be admin-only? The current screen and SQL function allow active staff to submit cost, while cost reads are restricted.
2. **Role matrix:** Are staff permitted to create stock? The database permits it and UI exposes it, but the documentation only explicitly assigns staff day-to-day stock/order work and admin price/cost management.
3. **Orders and payments:** Should payments be capped by the outstanding balance? Current logic permits any nonzero positive or negative amount and does not enforce a balance/reconciliation rule.
4. **Order ownership:** Should active users see every order, as current RLS does, or only orders they created/are assigned to?
5. **Price edits:** Should the admin-only `set_unit_price()` be reachable from the UI? Should price changes be restricted to in-stock units as the function currently does?
6. **User lifecycle:** What is the intended operational method to create users, reset passwords, deactivate staff, and change roles? Only seed-time service-role account creation is implemented.
7. **Data retention/privacy:** What retention and deletion rules apply to customer contact details, staff profiles, audit events, and financial records?
8. **Operational scale:** What inventory, order, and concurrent-user volumes must be supported? Are fixed result limits acceptable?
9. **Read failures:** Should database read errors show a user-visible error/retry state instead of looking like empty results?
10. **Deployment:** How are PR previews provisioned when Vercel Git deployments are disabled and the GitHub workflow handles only `main` production deploys?
11. **Environment setup:** Should `.env.example` be added and maintained, as README setup currently instructs?
12. **Terminology/status rules:** Is `reserved` intended only for units attached to drafts? Is there a desired workflow for `written_off` units? Current app has no action to write off a unit.
13. **Product outcome:** Which operational measures (e.g. reconciliation accuracy, order completion time, stock accuracy) define success?
14. **Accessibility and mobile:** Which accessibility standard and device/browser support are required?

## Future Improvements

These are proposals, not established requirements:

- Resolve the stock-cost permissions question and align the creation form, RPC authorization, role descriptions, and documentation.
- Add admin tools for profile/user management and in-stock price changes if those capabilities are in scope.
- Add stock editing and unit event-history views if staff need to maintain or audit item records.
- Add pagination and server-side report aggregation/filtering when data volumes require it.
- Add explicit database read-error states and retry affordances.
- Add payment reconciliation safeguards or warnings after clarifying overpayment/refund rules.
- Add workflow confirmations and accessible submission/pending/error feedback where operational risk warrants them.
- Establish and test supported mobile layouts, accessibility criteria, and browser support.
- Add SQL tests for RLS and transactional state functions; add migration validation in CI.
- Reconcile deployment documentation with actual preview/production workflows and provide a safe environment template.
- Define privacy retention, backup/recovery, monitoring, and operational support requirements.

## Acceptance Criteria

The following criteria define the documented current baseline and are suitable for validating a faithful implementation. Items marked “policy decision” require an answer before they can be asserted as product acceptance.

1. An unauthenticated request to a protected application route is redirected to `/login`; a successful sign-in reaches `/stock`; invalid credentials display a generic error.
2. A user with no active profile cannot use the authenticated operational UI and can sign out.
3. Stock shows unit SKU, title, category, location, status, and price; status filtering and title/SKU search work over the current result set; the list limit is 200.
4. Unit prices/costs are persisted and calculated as integer pence, and invalid formats (including more than two decimal places) are rejected server-side.
5. An active user can create a unit through the current flow; creation writes unit, cost record, and creation event atomically.
6. Staff cannot read cost or margin rows through direct Supabase access; admins can. The cost-entry permissions decision must be resolved separately before a stricter role expectation can be accepted.
7. An active user can create a draft order with valid customer details, add an available unit, and remove a unit only while the order is draft.
8. Concurrent/repeated attempts cannot place a unit on multiple active order lines; adding/removing units updates their stock state consistently.
9. Empty draft orders cannot be committed. A committed order marks its active units sold and preserves the price snapshot on the line.
10. A committed order can be marked delivered. Draft cancellation is available to active users; committed cancellation is admin-only; delivered/cancelled orders cannot be cancelled.
11. A nonzero payment/refund entry can be recorded only against committed/delivered orders; existing payment rows cannot be updated/deleted through authenticated application access.
12. Stock status counts are available to active users; only admins receive sold-unit cost and margin details.
13. A failed form mutation displays an error message rather than a success message.
14. Automated unit tests and TypeScript checks pass in CI. Database RLS/function behavior should have automated SQL tests before being treated as verified acceptance.
15. **Policy decision:** define whether staff may enter costs during unit creation, whether payment totals may exceed order totals, and whether all active users may access all orders.
16. **Operational decision:** define performance, accessibility, privacy-retention, recovery, and deployment-preview acceptance thresholds before production use.
