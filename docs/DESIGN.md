# Mini Ops Design System

**Status:** Current-state analysis and forward-looking design reference, based on `docs/PRD.md` and the inspected application on 2026-12-16.

This document is not a claim that the proposed patterns are already implemented. Use the labels below throughout:

- **Current** — directly evidenced in the existing pages, component code, or stylesheet.
- **Design direction** — proposed, implementation-ready guidance for future UI work.
- **Open question** — a product decision that should be resolved before changing related behavior.

The PRD remains the source of truth for product capabilities and business rules. This document guides visual presentation and interaction design without changing those rules.

## A. Design Vision

### Design philosophy

Mini Ops should feel like a calm, dependable back-office workbench for staff handling one-off stock and customer orders. Prioritise legibility, quick scanning, predictable workflows, and clear financial information over visual decoration. Use compact but comfortable layouts suited to repeated operational tasks.

### Intended experience

- Staff should quickly find an item, understand its availability and selling price, and move through an order without ambiguity.
- Admins should be able to distinguish privileged cost/margin information from ordinary operational data.
- State-changing actions should be visually clear, have an understandable result, and avoid accidental activation.
- Forms and tables should remain usable with a keyboard, on narrow screens, and in either light or dark appearance.

### Design goals

1. Keep the existing straightforward and restrained visual language.
2. Make hierarchy consistent across Stock, Orders, Order detail, and Reports.
3. Use meaningful status and feedback treatments without relying on colour alone.
4. Make operational controls and financial values easy to scan.
5. Improve responsive behavior and accessibility without adding unnecessary interface elements.
6. Preserve role-based confidentiality: presentation must never expose information the data layer does not authorize.

### Target audience and expectations

The primary audience is store staff using a username/password account to manage stock and orders, likely during routine operations. Admins perform the same workflows and additionally view costs and margins. These personas come from the PRD; no user research, device analytics, or validated usability study is available.

## B. Visual Identity

### Brand personality and direction

**Current:** The product is named Mini Ops and models a fictional furniture clearance outlet. Existing styling uses warm off-white/charcoal neutrals, a muted forest-green accent, understated borders, and little decoration.

**Design direction:** Keep the visual identity practical, grounded, and quietly confident. Avoid consumer-retail promotional styling, large hero imagery, gradients, or ornamental graphics. The interface is an operations tool, not a furniture catalogue.

### Colour palette

The first two columns are the current CSS values. Status colours are proposed semantic additions; status badges currently use the same neutral border treatment.

| Purpose | Current light | Current dark | Proposed guidance |
|---|---|---|---|
| Page background | `#F6F5F2` | `#161614` | Keep as the main canvas |
| Surface/card | `#FFFFFF` | `#1F1F1C` | Cards, tables, inputs |
| Primary text | `#1D1D1B` | `#ECEBE6` | Body text and headings |
| Muted text | `#6B6B66` | `#9A9A93` | Secondary labels and metadata; do not use for essential content if contrast is insufficient |
| Border/divider | `#DDD9D0` | `#33332F` | Inputs, card/table edges, separators |
| Primary accent | `#2F5D50` | `#7FB5A3` | Links and primary actions |
| Danger | `#A63D2F` | `#E07A6B` | Destructive/irreversible actions and error emphasis |
| Focus ring | Not explicitly defined | Not explicitly defined | Proposed light `#1D5FDB`; dark `#9EC5FE` |

Proposed semantic status pairs. These are additions, not current UI colours:

| Meaning | Light text / surface | Dark text / surface |
|---|---|---|
| Available / success | `#1F5E43` / `#E7F3EC` | `#A6DDBA` / `#17352A` |
| Reserved / attention | `#704D00` / `#FFF3CC` | `#F3CB70` / `#3A2D12` |
| Sold / neutral-complete | `#575852` / `#ECEBE6` | `#D0D0C8` / `#30302C` |
| Written off / danger-muted | `#8C2F23` / `#FCEAE7` | `#FFB4A9` / `#3D211E` |

**Design direction:** Use status text as well as tint/border; do not communicate stock or order state through colour alone. Keep the existing primary and danger colours for action semantics. Verify actual text/background pairings against WCAG AA when implemented, including hover, focus, disabled, and dark-mode states. Do not introduce a separate “secondary brand” hue without a product need.

### Typography

**Current:** The app uses the system stack `system-ui, -apple-system, sans-serif`, with a 15px body at 1.5 line-height. Page headings are 22px, second-level headings 17px, table headers 12px uppercase with letter spacing, and labels 13px. No custom font files or type library are present.

**Design direction:** Continue with the system stack for speed and native platform rendering. Use the following hierarchy consistently:

| Role | Size / line-height | Weight | Use |
|---|---:|---:|---|
| Page title | 22px / 1.3 | 600–700 | One `h1` per page |
| Section heading | 17px / 1.35 | 600 | `h2` section titles |
| Subsection/important value | 15px / 1.4 | 600 | Compact subsection titles, key totals |
| Body/control | 15px / 1.5 | 400 | Main copy, buttons and inputs |
| Field label | 13px / 1.4 | 500 | Form labels |
| Table header/metadata | 12px / 1.4 | 600 | Table headings and nonessential metadata |

Keep visible text at 12px or larger. Do not use uppercase for body copy. Reserve tabular numerals for money, counts, and other columns where alignment helps comparison.

### Iconography

**Current:** No icon set or icon-based navigation is used; navigation and actions are text-first.

**Design direction:** Continue using concise text labels for primary navigation and actions. Do not add an icon library for decoration. If an icon is later justified, use a consistent 16–20px simple line style, pair it with visible text for important actions, and mark purely decorative icons as hidden from assistive technology. Do not use emoji as interface icons.

### Images and illustrations

**Current:** No product images, illustrations, or image assets are used on operational pages.

**Design direction:** Do not add decorative imagery. A future stock-image feature would require a product decision and consistent thumbnail sizing, alt-text rules, and missing-image behavior; it is not part of the current UI.

## C. Layout and Structure

### Overall application shell

**Current:** The root layout sets `lang="en-GB"` and loads global CSS. Authenticated pages share a horizontal header and a centered `main` region with `max-width: 1000px` and `24px` padding. The login page is outside that authenticated shell. There is no sidebar or footer.

**Design direction:** Keep a single-column shell; the current product does not need a sidebar. Preserve the 1000px content maximum for normal data pages. Keep the global navigation visible at the top and avoid sticky/fixed positioning unless user testing shows a need. No footer is required for this internal tool.

### Navigation

- **Current:** Header links are Stock, Orders, and Reports. The product name appears at left; signed-in full name, role badge, and Sign out appear at right.
- **Design direction:** Keep this order and terminology. Provide a clear active-page treatment for the current route, including an accessible `aria-current="page"` indication. Navigation links remain links; form actions remain buttons.
- Keep Sign out visually secondary and separate from primary page actions.
- Do not add a sidebar or additional destinations until the product adds the corresponding capabilities.

### Content hierarchy and spacing

- Start every page with one page title, then an optional feedback message, then the main content.
- Use section headings to separate tables, detail groups, and forms.
- Keep related values together; order totals and balances should be visually grouped.
- **Current:** Header uses `12px 24px` padding; main uses `24px`; cards use `16px`; tables use `8px 12px` cell padding; forms use `10px` gaps.
- **Design direction:** Use the spacing tokens in Section H. Favor consistent vertical spacing over page-specific inline margins.

### Header, footer, sidebar

- Header: use the surface background and bottom border already present. On narrow screens, allow a deliberate two-row layout rather than letting controls become compressed.
- Footer: none currently; do not add one without content or operational need.
- Sidebar: none currently; do not add one while there are only three primary sections.

### Grid and alignment

**Current:** Form grids use `repeat(auto-fit, minmax(170px, 1fr))` with 10px gaps. Flex rows wrap and align controls to the bottom. Tables span their containing width. Numeric table cells align right and use tabular numerals.

**Design direction:** Retain auto-fit grids for compact forms, but use full-width rows for long address/description fields where useful. Align labels and controls consistently. Keep numeric values right-aligned and preserve semantic table markup.

## D. Component Design System

The descriptions below distinguish current visual behavior from guidance for new or revised components.

### Buttons

- **Current:** Primary buttons use the green accent and white text. `.secondary` buttons are transparent with a neutral border. `.danger` buttons are transparent with a red border/text.
- **Design direction:** Use primary for the main submit/commit action in a section; secondary for filtering, removing a draft line, or sign out; danger only for destructive actions such as cancellation. Use clear action verbs (“Create draft order”, “Record payment”). Avoid multiple primary buttons competing in one visual group.
- Provide hover, active, keyboard-focus, and disabled states. Disabled must be distinguishable without relying only on colour. Target at least 44px control height on touch layouts; desktop controls must still meet WCAG 2.2 AA target-size requirements or their spacing exception.

### Inputs and dropdowns

- **Current:** Inputs/selects share inherited system typography, 7px by 10px padding, 1px border, 6px radius, surface background, and foreground text.
- **Design direction:** Keep labels visibly above controls; preserve native select and input behavior. Use correct input types and `inputMode` for data entry. Placeholders are examples, never substitutes for labels. Show required/optional status in text where it is not obvious. Provide clear focus and invalid states.
- Ensure select options remain readable in both themes and do not rely on custom widgets unless native controls cannot meet the workflow.

### Forms

- Group related fields and use a consistent grid on larger screens, one column on mobile.
- Keep the submit button at the end of the related field group.
- Preserve current server-side validation as authoritative. Client-side hints may improve convenience but must not replace it.
- If validation fails, retain entered values where technically appropriate, associate error text with the field, and move focus or announce the error summary; this is proposed because current validation returns a page-level flash.
- **Open question:** Cost is currently collected in the stock form for all roles despite the PRD's unresolved cost-entry policy. Do not design role-specific visibility or relabel the field until that policy is decided. Whatever UI is selected must agree with database authorization.

### Cards

- **Current:** White/dark surface, neutral border, 8px radius, 16px padding, and bottom margin; no shadow.
- **Design direction:** Use cards to group a form, customer/order summary, or report metric. Avoid cards around every table or individual text item. Keep the existing no-shadow approach.

### Tables

- **Current:** Full-width native tables with uppercase 12px headers, left-aligned text by default, 8px vertical/12px horizontal cell padding, bottom dividers, and right-aligned numeric columns.
- **Design direction:** Use tables for stock, orders, line items, payments, and report rows. Maintain `<table>`, `<thead>`, `<th scope="col">`, and `<tbody>` semantics. Keep a visible header and clear row separation. Use tabular numerals for money. On small screens, put the table in a labelled horizontal-scroll region rather than dropping important fields or rendering every row as a card.
- Empty results should use a concise row message spanning the table columns. Do not imply that a read failure is an empty result.

### Navigation menus

- **Current:** A simple horizontal set of text links; there is no menu button or dropdown.
- **Design direction:** Retain this until it no longer fits. If a compact mobile menu is introduced, it must be a semantic button with expanded state, keyboard operation, and focus management.

### Modals and dialogs

- **Current:** None.
- **Design direction:** Do not add a general-purpose modal system without a need. For cancellation or another action with irreversible business consequences, first decide whether confirmation is required. If a modal is approved, it must have an accessible name, move focus into the dialog, keep focus contained while open, close with Escape when safe, and restore focus to its trigger. A native confirmation is an alternative only if the product accepts its platform-specific appearance and accessibility.

### Tooltips

- **Current:** None.
- **Design direction:** Avoid tooltips for required instructions, field names, status meaning, or actions. If later used for supplemental context, the same information must remain available to keyboard and touch users and must not be the only way to understand a control.

### Notifications and alerts

- **Current:** `Flash` renders one page-level success (`.flash.ok`) or error (`.flash.error`) paragraph; error takes precedence when both values are present. Messages arrive through query parameters.
- **Design direction:** Keep feedback near the page title or the form that caused it. Use concise, specific language. Mark successful updates as a polite status announcement and actionable errors as an alert; preserve text/icons alongside colour. Do not add transient toasts for business-critical outcomes that could disappear before users read them.

### Tabs

- **Current:** None.
- **Design direction:** Do not use tabs to divide the existing pages. Use section headings and normal page flow. Introduce tabs only if content volume grows and users need to switch between peer views.

### Loading and pending states

- **Current:** No explicit loading indicator, submit-pending state, or disabled-during-submit treatment is defined.
- **Design direction:** For server actions that take perceptible time, prevent duplicate submissions, preserve the submit button's dimensions, and show a short progress label or indicator. Keep the state accessible to assistive technology and respect reduced-motion preferences. Do not invent progress percentages for indeterminate work.

### Empty states

- **Current:** Stock, orders, order items, payments, and admin margin tables have simple explanatory empty rows/text.
- **Design direction:** State what is empty and, where a supported next action exists, point to it. Do not show a decorative illustration or an action that the current role cannot perform.

### Error states

- **Current:** Mutation errors are generally shown through flash messages. Some read errors are not distinguished from empty data.
- **Design direction:** Use clear, nontechnical error copy and preserve enough context to recover. For invalid fields, show local guidance; for service failures, show a page-level alert and do not present a success-shaped empty state. Do not expose secrets, SQL details, or raw stack traces in user-visible errors.

## E. Page-by-Page Design

### `/` — Root redirect

- **Purpose:** Route the user to `/stock`.
- **Current structure/components:** No rendered home page; the server redirects.
- **Interactions:** Navigation only.
- **Responsive behavior:** Not applicable.
- **Design direction:** Keep this as a redirect unless a deliberate dashboard/home capability is approved.

### `/login` — Sign in

- **Purpose:** Authenticate internal staff/admins.
- **Current hierarchy:** Centered narrow card; Mini Ops title; optional error flash; username and password fields; Sign in button; visible text `vesron: 1.1.5`.
- **Interactions:** Native form posts to the login server action; autocomplete hints are present; failure returns a generic login message, success goes to Stock.
- **Responsive behavior:** Card has a 340px maximum width and a top margin based on viewport height; it can use available width on smaller viewports.
- **Design direction:** Keep the focus on the two fields and one primary action. Confirm whether the version text is intentional; remove or explain it only after that product decision. Ensure the login card has sufficient horizontal padding on small devices and does not rely on viewport-height positioning when the on-screen keyboard is open.

### Authenticated shared layout

- **Purpose:** Provide consistent branding, navigation, identity/role context, and sign-out.
- **Current hierarchy:** Header with Mini Ops, Stock/Orders/Reports links, signed-in full name and role badge, Sign out form; page content in centered `main`.
- **Interactions:** Navigation uses links; sign out uses a form button. Users with no active profile see a restricted message and sign-out action instead.
- **Responsive behavior:** Current CSS has no explicit header breakpoint or wrapping rule.
- **Design direction:** Add an active-link treatment and deliberate responsive header layout. Keep identity context visible without crowding the navigation; use an accessible compact navigation only if the simple wrapping layout proves insufficient.

### `/stock` — Stock list and add unit

- **Purpose:** Find and review individual inventory units; add a unit.
- **Current hierarchy:** Page title; flash message; GET search and status filter; stock table; “Add a unit” section with card/form.
- **Main components:** Search input, status select, Filter button, columns for SKU/title/category/location/status/price and admin-only cost, unit creation fields.
- **Interactions:** Search matches title/SKU; status filters available options; table has no row action. Create form submits unit data and shows success/error flash.
- **Responsive behavior:** The add form uses an auto-fit grid; table has no explicit mobile overflow treatment.
- **Design direction:** Keep filters adjacent and visually distinct from create-unit form. Preserve stable column labels and right-aligned prices. On mobile, allow horizontal table scrolling and stack search/filter controls. Resolve the cost-entry policy before role-specific form design.

### `/orders` — Order list and create draft

- **Purpose:** Review recent orders and start a draft.
- **Current hierarchy:** Page title; flash; orders table; “New order” heading and form card.
- **Main components:** Order number, customer, status, total, paid, Open link; customer name/phone/email/delivery address inputs.
- **Interactions:** Open navigates to an order detail route; form creates a draft and redirects to its detail page. Empty list shows “No orders yet.”
- **Responsive behavior:** Create form uses the shared auto-fit grid; table has no explicit narrow-screen behavior.
- **Design direction:** Preserve table-first comparison and provide a mobile scroll container. Make the create action clear without competing with table navigation.

### `/orders/[id]` — Order detail and operations

- **Purpose:** View an order and perform actions permitted by its lifecycle and role.
- **Current hierarchy:** Back-to-orders link; order number/status; flash; customer details card; Items table; draft-only Add a unit form; total/paid/balance summary; state-action buttons; Payments table; committed/delivered payment form.
- **Interactions:** Draft users can add/remove units and commit; committed orders can be marked delivered; draft orders can be cancelled by active users and committed orders by admins; committed/delivered orders accept payment entries/refunds.
- **Responsive behavior:** Add/payment forms use flex/grid styles; tables have no explicit overflow handling; action groups wrap via `.row`.
- **Design direction:** Visually separate the high-priority order summary from state actions and history. Keep balance legible, with explicit labels (not colour alone). Give destructive cancellation visual separation. Confirmation for commit/cancel remains an open product decision. On mobile, stack summary and controls and horizontally scroll line/payment tables.

### `/reports` — Status counts and admin margins

- **Purpose:** Show inventory counts and, for admins, sold-unit revenue/cost/margin.
- **Current hierarchy:** Page title; “Stock by status” cards; “Margin on sold units” section; staff-only explanatory message or admin totals/table.
- **Interactions:** Read-only. Admin margin rows sort descending by margin. Empty report has a message.
- **Responsive behavior:** Status cards use wrapping flex rows; margin table has no explicit narrow-screen treatment.
- **Design direction:** Preserve a compact set of status summaries and clear distinction between counts and financial report. Keep cost/margin entirely absent from staff-facing markup/data. On narrow screens wrap summary cards and provide a scroll region for the admin table.

### Shared `Flash` component

- **Purpose:** Present one success or error message following a navigation/action.
- **Current behavior:** Error wins if both props are present; otherwise success, otherwise nothing.
- **Design direction:** Maintain consistent placement and accessible announcement semantics on all pages. Avoid duplicate alerts for the same action.

## F. User Experience (UX)

### Core journeys

1. **Sign in:** Protected route redirects to login; user enters username/password; success navigates to Stock; failure returns a generic error.
2. **Find stock:** User searches by title/SKU or filters status, scans table fields, and reads price. Admin can also read cost.
3. **Create and progress an order:** User creates a draft with customer details, adds available units, reviews totals, commits, records payments, and marks delivered. Draft or committed cancellation follows role/state rules.
4. **Review reports:** All active users see status counts; admins also see margin data.

These are existing workflows from the PRD; this section describes interaction presentation, not new business functionality.

### Navigation and interaction patterns

- Keep global navigation stable across authenticated pages.
- Use links for navigation and buttons for actions. Make action labels describe the outcome.
- Use standard form submission; do not require hover-only interactions.
- Keep feedback adjacent to the page title/form and retain users in a context that lets them recover from errors.
- Preserve query-backed search/filter state after navigation where possible.

### Feedback and confirmation

- Success messages should state the result (“Unit added”, “Order committed”, “Payment recorded”).
- Error messages should be plain language, identify the affected operation, and explain the next safe step if known.
- Do not say an action succeeded when a Supabase mutation failed.
- Existing state-changing controls have no confirmation prompt. Decide separately whether commit or cancellation requires confirmation; confirmation must state the consequential outcome, especially that cancellation releases units or a committed order requires admin privileges.

### Form validation and error prevention

- Keep visible labels; show required fields with native `required` where appropriate.
- Use helper text for financial formatting and negative refund semantics.
- Validate on the server, consistent with the PRD; client hints are supplementary.
- For invalid submissions, associate messages with relevant fields when possible; provide a page-level announcement when redirect validation is used.
- Prevent accidental double-submit when an action is pending.
- Preserve typed data after validation errors where feasible.

### Accessibility and keyboard use

- Every control must be reachable and operable with keyboard alone.
- Maintain a logical focus order matching visual order. Do not remove outlines without a visible replacement.
- Use semantic headings in order, labelled tables, native form controls, and visible labels.
- Keep all actions available without a pointer and do not encode state using colour alone.
- Follow WCAG 2.2 AA guidance in Section I.

## G. Responsive Design

The current stylesheet has no explicit media breakpoints. The existing auto-fit form grid and wrapping flex rows provide some intrinsic responsiveness, but the header and tables have no defined narrow-screen behavior.

The breakpoints below are **proposed design tokens**, not existing implementation facts. Use content-driven adjustments rather than adding breakpoints that do not solve an observed issue.

| Range | Intended use | Layout guidance |
|---|---|---|
| Small/mobile: `< 640px` | Phone portrait/compact browser | One-column forms; reduce main padding to 16px; header becomes two rows or a compact accessible menu; action groups wrap; tables scroll horizontally within their own labelled container; keep primary action visible after its form |
| Medium/tablet: `640–1023px` | Tablet and narrow desktop | Main padding 20–24px; form grid can use two columns when fields fit; header remains horizontal if it does not crowd identity/actions; tables use available width or local scrolling |
| Desktop: `1024–1279px` | Standard desktop/laptop | Centered content up to existing 1000px maximum; multi-column forms where useful; full table columns visible when they fit |
| Large: `≥ 1280px` | Wide desktop | Keep reading width capped at 1000px; do not stretch text and operational tables across the entire viewport; retain consistent gutters |

### Responsive rules

- Avoid whole-page horizontal scrolling; isolate horizontal overflow to tables only when necessary.
- Do not hide critical columns such as status, price, totals, or payment amount without an accessible alternative.
- Inputs should be full-width within their mobile grid column.
- Tables must have a programmatic label or caption when placed in a scroll region, and scrollbars must remain usable by keyboard/touch.
- Do not use viewport-height centering for login in a way that hides controls when the mobile keyboard is open.
- Verify header wrapping, focus visibility, and table scroll behavior at 320px, 375px, 768px, 1024px, and 1440px widths.

## H. Design Tokens

Use semantic tokens rather than repeating raw values in new styles. Current values are marked **current**; values for missing states are **proposed**.

```css
:root {
  /* Colour: current light theme */
  --color-bg: #f6f5f2;
  --color-surface: #ffffff;
  --color-text: #1d1d1b;
  --color-muted: #6b6b66;
  --color-border: #ddd9d0;
  --color-accent: #2f5d50;
  --color-danger: #a63d2f;

  /* Colour: proposed interaction/status tokens */
  --color-focus: #1d5fdb;
  --color-success-text: #1f5e43;
  --color-success-surface: #e7f3ec;
  --color-warning-text: #704d00;
  --color-warning-surface: #fff3cc;
  --color-neutral-status-text: #575852;
  --color-neutral-status-surface: #ecebe6;
  --color-danger-surface: #fceae7;

  /* Typography: current family and baseline */
  --font-sans: system-ui, -apple-system, sans-serif;
  --text-body: 15px;
  --line-body: 1.5;
  --text-page-title: 22px;
  --text-section-title: 17px;
  --text-label: 13px;
  --text-meta: 12px;

  /* Spacing: proposed 4px-based scale */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;

  /* Geometry: current */
  --radius-control: 6px;
  --radius-card: 8px;
  --radius-pill: 999px;
  --border-width: 1px;
  --content-max: 1000px;

  /* Elevation: current */
  --shadow-card: none;

  /* Motion/layers: proposed, since the current UI has no transitions/overlays */
  --duration-fast: 150ms;
  --duration-standard: 200ms;
  --ease-standard: ease;
  --z-base: 0;
  --z-sticky: 10;
  --z-dropdown: 20;
  --z-dialog: 50;
}
```

In dark mode, remap the semantic surface/text/border/accent/danger tokens to the current dark values in Section B. Add dark status pairs from the same table. Do not simply invert colors. No sticky layer or dialog is currently used; do not assign those z-index levels unless such a component is approved.

The current stylesheet does not define spacing, font-weight, shadow, focus, or animation tokens. The scale above standardizes future work; it is not a claim that every existing inline value already follows it.

## I. Accessibility

Target **WCAG 2.2 AA** for new and revised UI. Existing code has semantic labels and native controls, but a full audit has not been performed; this is a target, not a claim of current conformance.

### Contrast and colour

- Normal text must meet at least 4.5:1 contrast; large text at least 3:1.
- Meaningful control boundaries, focus indicators, and graphical state indicators must meet applicable non-text contrast requirements.
- Verify every foreground/background combination, including muted text, flash alerts, status chips, focus, hover, disabled, and dark mode. Do not assume a palette pairing passes without testing.
- Pair colours with visible status text or another non-colour cue.

### Keyboard and focus

- All links, form controls, buttons, and any future menu/dialog must work by keyboard.
- Provide a persistent visible focus indicator with sufficient contrast; never rely only on browser hover styling.
- Keep DOM and tab order aligned with the visual order. Avoid positive `tabindex`.
- If a modal is introduced, apply focus entry, containment, Escape behavior where safe, and focus restoration as described in Section D.

### Screen readers and semantics

- Use one clear `h1` per page and ordered section headings.
- Use native buttons for actions and anchors for navigation.
- Give each input a persistent programmatic label; connect help and errors with `aria-describedby`.
- Mark table header cells with appropriate scope; provide a caption or accessible name for data tables and scroll regions.
- Announce action success through a polite status and important errors through an alert/live region without moving focus unnecessarily.
- Hide decorative icons from assistive technology; do not hide meaningful status text.

### Targets and motion

- Meet WCAG 2.2 AA target-size requirements; where space allows, aim for a 44×44 CSS-pixel touch target.
- Respect `prefers-reduced-motion`; do not rely on animation to communicate state.
- Support browser zoom and reflow at 320 CSS pixels without loss of essential content, except localized two-dimensional data such as a table may use a contained scroll area where appropriate.

## J. Dark and Light Modes

- **Current:** Both themes are present through `@media (prefers-color-scheme: dark)`. There is no in-app theme toggle or saved preference.
- **Requirement for future styling:** Continue supporting both themes and follow the operating-system/browser preference. Do not make a theme toggle part of scope unless requested.
- Use semantic tokens so the same component structure works in either theme. Surfaces, borders, muted text, accent, danger, focus, and status colors must be reviewed independently in both modes.
- Keep financial values and status meaning equally legible. Never use a dark-theme color that only works on white, or vice versa.
- Ensure flash backgrounds, form controls, selects, table borders, focus rings, badges, and disabled states are all explicitly checked; translucent `color-mix()` overlays should not be the only contrast treatment.

## K. Design Consistency Rules

1. Read `docs/PRD.md` before adding a product-facing flow; preserve its business rules and open questions.
2. Treat this document as the visual/interaction reference. Do not describe a proposed design direction as if it already exists.
3. Use semantic CSS variables from Section H instead of introducing one-off colors, spacing, radii, or shadows.
4. Keep current copy plain, concise, and task-oriented. Use consistent terms: Stock, Orders, Reports, draft, committed, delivered, cancelled, in stock, reserved, sold, written off.
5. Use native HTML and server-rendered patterns already present unless a client-side component is necessary for an interaction.
6. Keep navigation links, form controls, primary/secondary/danger actions, cards, tables, and feedback consistent across pages.
7. Respect server-derived role permissions. Do not expose or imply access to cost/margin for staff. Resolve the stock cost-entry issue with product/security owners before changing it.
8. Use GBP display formatting from the existing money helper; align monetary values right in tables and do not introduce decimal floating-point UI calculations.
9. Keep desktop content aligned to the 1000px maximum and adapt forms/tables explicitly at the breakpoints in Section G.
10. Every new component must include default, focus, hover, disabled, error, and dark-mode states where those states apply.
11. Do not add icons, images, modals, tabs, tooltips, or a sidebar without a specific user problem they solve.
12. Check screen-reader semantics, keyboard operation, contrast, responsive reflow, and reduced-motion behavior before calling a design implementation complete.

## L. Design Improvements

The following are proposed improvements, not existing requirements or completed changes:

### Priority 1 — usability and accessibility foundations

- Add explicit visible focus styles and accessible live-region semantics to the existing flash feedback.
- Define active navigation styling and a responsive header layout.
- Add contained horizontal scrolling and accessible naming for data tables on narrow screens.
- Standardize form spacing and control sizes using semantic tokens; add explicit invalid/disabled/pending states.
- Review muted text and all light/dark color pairs for WCAG contrast.

### Priority 2 — operational clarity

- Add consistent semantic treatments for unit/order status while retaining readable text.
- Improve error recovery so backend read failures are not visually indistinguishable from empty data, in coordination with application error handling.
- Consider confirmations for cancellation or other consequential actions only after requirements are agreed.
- Clarify or remove the login version string `vesron: 1.1.5`.

### Priority 3 — conditional additions

- Consider pagination or progressive loading if product scale exceeds current fixed query limits.
- Consider more compact table behavior only after validating frequent mobile use; do not prematurely replace data tables with cards.
- Add a theme toggle only if users need a preference independent of the operating system.
- Add imagery only if a future inventory-photo workflow is approved.

### Open design/product questions

- Should staff be allowed to enter cost while creating a unit? The current UI exposes the field, while the PRD and business guidance call cost admin-only. Resolve authorization and policy before designing role-specific stock forms.
- Is the visible login version string intended branding, environment metadata, or accidental text?
- Are users primarily on desktop, tablet, or mobile, and are touch targets a frequent operational need?
- Should commit/cancel require confirmation, or is database validation plus inline feedback sufficient?
- Is the automatic system theme preference enough, or do users need a manual theme control?
- Which accessibility conformance/testing process is required beyond adopting WCAG 2.2 AA as the design target?
