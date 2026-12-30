# Spec: Accountable

This spec describes the whole product as it stands today: the problem it solves, what it does and how it's designed. It is the authority on both. When a change alters the product, this spec changes with it.

`docs/TECH_STACK.md` lists the stack, and the brand skill (`.claude/skills/brand/SKILL.md`) sets the fonts, colors and tone. Requirement IDs (such as R-PIPE-3), section numbers and concern numbers are cited in code comments and tests, so keep them stable: add new ones instead of renumbering.

## Overview

### The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### The product

Accountable is a business management system. Today it is a complete sales CRM for one person, running on their own computer: a private Salesforce that does the everyday CRM essentials really well. It is meant to grow into a full Business OS, including ERP. It should feel sharp, modern and professional, and be a pleasure to use. It has a light mode and a dark mode.

It has five sections:

- **Dashboard**, the landing page: how sales are going at a glance, and the follow-ups that need attention.
- **Organizations**: the companies we do business with, each with its contacts and deals.
- **Contacts**: the people we deal with. A lead is a contact with the lead status, so there's no separate list of leads.
- **Deals**: the potential sales, each with a stage, value and close date.
- **Pipeline**: the deals as cards on a board, one column per stage.

It keeps four kinds of record: organizations, contacts, deals and activities. An activity is something that happened, or needs to happen, with a contact or deal.

### Who uses it

One salesperson, on their own computer, every day. No other systems are connected.

### Not in the product today

- Sign-in, user accounts, several users, or a record of who did what.
- A layout for phones, or following the device's own dark mode setting.
- AI features.
- Email, calendar or phone integrations.
- Currencies other than US dollars.
- Reports beyond the dashboard.
- Tags, custom fields, or changing the pipeline stages.
- Importing or exporting data.
- Access from beyond the computer it runs on.

---

## 1. Requirements

Each requirement has an ID so that code, tests and other documents can refer to it.

### 1.1 Running and data

- **R-RUN-1** `npm run dev` starts the backend and the frontend together, on Mac, Linux and Windows. The app is at `http://localhost:5173`. `docs/STATUS.md` says how to install and run it (concern 1).
- **R-RUN-2** The app needs no internet connection once it is installed, fonts included.
- **R-RUN-3** When the backend starts and the database file doesn't exist or holds no records, it creates the tables and loads the sample data before serving requests. A database with any record in it is left alone.
- **R-RUN-4** `npm run seed` deletes all data and loads fresh sample data. It works whether or not the app is running. After a browser refresh the app shows the sample data.
- **R-RUN-5** `npm test` runs the Vitest, pytest and Playwright tests and exits with a non-zero code if any of them fails. The tests use their own databases and ports, so they never touch the user's data and can run while the app is running.
- **R-DATA-1** Every change is written to SQLite before the API responds, so it survives a refresh and a restart.

### 1.2 Records

| Record | Fields | Rules |
|---|---|---|
| Organization | name, website, industry, notes | Name is required. Website is a URL, with `https://` added if it's missing. Industry is chosen from a list (see 2.2) or left blank. |
| Contact | first name, last name, email, phone, job title, organization, status | First and last name are required. Email must be valid if given. Organization is optional. Status is lead, qualified or customer, and defaults to lead. |
| Deal | name, organization, main contact, stage, value, probability, close date | Name, organization (only when adding), stage, value and close date are required. Value is a whole number of dollars from 0 to 1,000,000,000,000. Probability is a whole number from 0 to 100. The main contact is optional and must belong to the deal's organization when it is set (concern 6). |
| Activity | type, contact, deal, description, occurred at, follow-up date, done | The type is note, call or email. At least one of contact and deal is required. The description is required. Occurred at defaults to now. The follow-up date is optional. Done defaults to false and only matters when there is a follow-up date. |

- **R-REC-1** Every record keeps the time it was created and the time it was last updated.
- **R-REC-2** Stage probabilities: New 5, Qualified 20, Proposal 45, Negotiation 70, Won 100, Lost 0. A deal added at a stage starts with that stage's probability, unless another one is entered.
- **R-REC-3** When a deal's stage changes, by drag or by edit:
  - its probability becomes the new stage's probability. In the edit form, choosing a stage fills in that stage's probability, and the user can change it before saving.
  - a `stage_change` activity, "Moved from Proposal to Negotiation", is added to the deal, dated now.
  - its furthest stage reached is updated (concern 4).
  - when it moves to Won or Lost, its close date becomes today, even if another date was entered in the same edit. The date can be edited afterwards.
  - when it moves to Won and it has a main contact who isn't a customer yet, the contact becomes a customer, and a `status_change` activity, "Became a customer when Acme renewal was won", is added to the contact.
- **R-REC-4** Changing a probability by hand, without a change of stage, keeps that probability until the next change of stage.
- **R-REC-5** A deal is **late** when its stage is not Won or Lost and its close date is before today.
- **R-REC-6** A deal is **open** when its stage is not Won or Lost. **Expected revenue** is the sum of value × probability / 100 over open deals.

### 1.3 Deleting

- **R-DEL-1** Every delete first shows a dialog that names the record and says what will happen to its linked records, with counts. For example: "Delete Northwind Traders? Its 4 contacts and 3 deals will be kept, with no organization." The dialog has Cancel and a Raspberry Delete button.
- **R-DEL-2** Deleting an organization sets the organization of its contacts and deals to empty.
- **R-DEL-3** Deleting a contact sets the main contact of its deals to empty. Its activities with no deal are deleted, and its activities that also have a deal lose the contact and stay on the deal.
- **R-DEL-4** Deleting a deal deletes its activities with no contact, stage changes included. Its activities that also have a contact lose the deal and stay on the contact.
- **R-DEL-5** Deleting an activity asks first, too. System activities can't be deleted.

### 1.4 Tables (Organizations, Contacts, Deals)

- **R-TBL-1** A search box filters rows as the user types, matching any text column without regard to case. Numbers and close dates aren't searched.
- **R-TBL-2** Clicking a column heading sorts by that column. Clicking again reverses the order, and a third click returns to the default order. An arrow shows the current sort.
- **R-TBL-3** An "Add" button opens a form in a side panel. Each row has an Edit action, which opens the same form filled in, and a Delete action. Clicking a row opens the record's page.
- **R-TBL-4** Columns:
  - Organizations: name, industry, website, number of contacts, number of open deals, open pipeline value.
  - Contacts: name, status, organization, job title, email, phone. Above the table, status filter chips (All, Lead, Qualified, Customer) show their counts.
  - Deals: name, organization, main contact, stage, value, probability, expected revenue, close date. Late deals show a Raspberry "Late" tag beside the close date.
- **R-TBL-5** Default orders: organizations and contacts by name, deals by close date.
- **R-TBL-6** When the search or the filter matches nothing, the table says so and offers to clear it.

### 1.5 Record pages

- **R-PAGE-1** The organization page shows the organization's details, its contacts and its deals as compact lists with links, and Edit and Delete buttons. Each list has an "Add" button that fills in the organization.
- **R-PAGE-2** The contact page shows the contact's details, a link to their organization, their deals as main contact, their timeline, and Log activity, Edit and Delete buttons.
- **R-PAGE-3** The deal page shows the deal's details (stage, value, probability, expected revenue, close date, and the late tag if it's late), links to its organization and main contact, a stage control that changes the stage in one click (the four open stages, then "Mark won" and "Mark lost"), its timeline, and Log activity, Edit and Delete buttons.
- **R-PAGE-4** The timeline lists the record's activities newest first, by occurred at. Each entry shows an icon for its type, the description, the date and time, and the other record it is linked to, as a link. A follow-up shows its date, its overdue or upcoming state, and a "Mark done" checkbox, which can be unticked to open the follow-up again. Notes, calls and emails have Edit and Delete actions.
- **R-PAGE-5** A "Log activity" form on contact and deal pages has a type (call unless changed), a description, occurred at, an optional follow-up date, and an optional link to the other kind of record. On a contact page that link is one of the contact's deals or any deal. On a deal page it is the main contact by default, or any contact.

### 1.6 Pipeline

- **R-PIPE-1** There is one column per stage, in stage order. The four open stages share the width. Won and Lost are stacked in one narrower column on the right and show their cards compactly, the first 3 with a button for the rest, so the whole board fits without scrolling sideways.
- **R-PIPE-2** A card shows the deal's name, organization, value, probability and close date. A late card shows the late tag in place of the probability. The compact Won and Lost cards show the name and value only. Clicking a card opens the deal page.
- **R-PIPE-3** Dragging a card to another column changes its stage (R-REC-3). Dragging it within a column or into another column puts it exactly where it was dropped. The order is saved, so it is the same after a refresh. Drag and drop also works with the keyboard: Space or Enter picks a card up and drops it, Up and Down move it within a column, Left and Right move it to the next column, and Escape cancels.
- **R-PIPE-4** The board's header shows the count, late count, total value and expected revenue of open deals. Each open column's header shows its count, total value and expected revenue. The Won and Lost headers show their count and total value. All of them update as soon as a card is dropped, before the server responds. If the server refuses the move, the card goes back and an error message appears.
- **R-PIPE-5** Each open column has a "+ Add deal" button at its foot that opens the add-deal form with that stage set. The new deal goes at the top of its column. Won and Lost have no such button, but the form's stage list includes them. A deal moved to an open stage by edit, not by drag, also goes to the top of its new column.

### 1.7 Dashboard

- **R-DASH-1** Four KPI figures:
  - Open pipeline: the value and count of open deals, and how many are late.
  - Expected revenue.
  - Won this month: revenue, with the percentage change from last month, or "Nothing won in November" when there's nothing to compare with.
  - Win rate over the last 6 months, this one included: won ÷ (won + lost), by close date. It shows a dash when no deal closed.
- **R-DASH-2** A line chart of revenue won per month over the last 6 months including this one, by close date. The line carries on, dashed, from this month through the next 3 months as expected revenue: value × probability of the open deals whose close date falls in each month. For this month, that's the open deals closing from today to the end of the month, added to the revenue already won, so the dashed line starts where this month is expected to finish. When nothing is left to close this month, the two lines meet. A "Today" marker separates the two. Late deals aren't on the line, because their close date has passed. They count in the Open pipeline figure.
- **R-DASH-3** A bar chart of deals won and lost per month over the same 6 months: won above a centre line, lost below it, with the won count on each bar and the totals below the chart.
- **R-DASH-4** The pipeline visual: a vertical funnel of value reaching each open stage and Won (concern 4). Beside each stage are its value, its percentage of New and its number of deals. The value at each stage today is on the Pipeline page.
- **R-DASH-5** Follow-ups: activities with a follow-up date that aren't done, in two groups. "Overdue" lists those due before today, oldest first. "Next 7 days" lists those due from today through today + 7, soonest first. Each one shows the description, the linked contact and deal, its due date and a "Mark done" checkbox. Checking it removes it from the list straight away.
- **R-DASH-6** Recent activity: the 10 most recently occurred activities of every type, system entries included, each linked to its record. Activities dated in the future wait until their time comes.
- **R-DASH-7** Every dashboard figure is worked out by the backend from the current data, and the dashboard fetches it again whenever it is opened.

### 1.8 General

- **R-GEN-1** Designed for 1280 px wide and up. It stays usable down to 1024 px.
- **R-GEN-2** No errors or warnings in the browser console during normal use.
- **R-GEN-3** Forms validate as the user fills them in and show errors under the field they belong to, including errors from the server. Saving shows a short confirmation toast, "Deal saved". Other errors show as a toast.
- **R-GEN-4** Money is always shown with its currency, as `$48,500`. KPI figures of a million or more are shortened, as `$1.2M`, with the full amount shown on hover. Chart axes are shortened too, as `$72.3k`.
- **R-GEN-5** Dates are shown as `18 Dec 2026`. Follow-ups in a timeline add a relative date, such as "in 3 days" or "2 days overdue". On the dashboard, overdue follow-ups say how late they are ("9 days") and coming ones say when they're due ("Today", "Mon 21 Dec"), with the full date on hover.
- **R-GEN-6** Interactive elements can be reached and used with the keyboard. Dialogs trap focus and give it back to the button that opened them, and color is never the only signal.
- **R-GEN-7** While its data loads, a screen says "Loading…". If loading fails, it says why and offers "Try again". An unknown address shows a "Page not found" page.
- **R-GEN-8** A toggle on every page switches between light and dark mode straight away, without a reload. Light mode is the default, whatever the device's own setting. The choice is remembered in the browser, so it is the same after a refresh or a restart, and `npm run seed` doesn't change it. A page opens in the remembered mode, with no flash of the other one.
- **R-GEN-9** Every screen follows the mode, including charts, dialogs, side panels, toasts, and the browser's own controls such as date pickers and scrollbars. Text meets the same contrast in both modes (2.4).

---

## 2. Design

### 2.1 Architecture

```
accountable/
├── package.json          npm scripts, workspaces: ["frontend"], devDeps: concurrently, @playwright/test
├── playwright.config.ts  end-to-end test setup, with its own servers and database
├── pyproject.toml        backend deps (uv); installs backend/app as the package `app`
├── uv.lock
├── backend/
│   ├── app/
│   │   ├── main.py       FastAPI app, includes each area's router, error responses, startup (create + seed if new)
│   │   ├── core/         db.py (engine, settings), tables.py (all tables, one MetaData), clock.py,
│   │   │                 errors.py, validation.py (field rules that areas share)
│   │   ├── organizations/  router.py, schemas.py, service.py
│   │   ├── contacts/       router.py, schemas.py, service.py
│   │   ├── deals/          router.py, schemas.py, service.py, stages.py (stage rules, positions)
│   │   ├── activities/     router.py, schemas.py, service.py
│   │   ├── dashboard/      router.py, service.py
│   │   └── seed.py       sample data generator, also run by `npm run seed`
│   └── tests/            pytest
├── frontend/
│   ├── package.json
│   ├── vite.config.ts    proxy /api → backend, Vitest settings
│   └── src/
│       ├── app/          App, routes, layout, icon rail, color mode and its toggle, query client
│       ├── api/          client.ts (typed fetch wrapper), invalidate.ts (refresh after a change)
│       ├── components/   shared UI used by two or more features (Button, Panel, Tag, DeleteDialog, DataTable, …)
│       ├── features/     organizations, contacts, deals, activities, pipeline, dashboard:
│       │                 pages and forms, with each feature's own api.ts (types + TanStack Query hooks) and schema.ts
│       ├── lib/          money/date formatting, stage metadata, form helpers
│       └── styles/       tokens.css, global.css, fonts.ts
├── e2e/                  Playwright Test specs and fixtures
├── eslint.config.mjs     frontend lint rules
├── .github/workflows/    ci.yml: secrets scan, then `npm run check`, on every push
├── lefthook.yml          the git pre-commit hook: format, lint, types and secrets
├── .claude/hooks/        Claude Code's hooks: check at the end of a turn, protect .env
├── scripts/              test-all.mjs, run by `npm test`; check.mjs, run by `npm run check`
└── data/                 accountable.db (git-ignored)
```

**Code layout.** Code is grouped by business area, not by kind of code, so a future area such as invoices is a new folder and existing areas barely change.

- **Backend:** each area has a `router.py` (HTTP only), `schemas.py` (Pydantic) and `service.py` (plain functions that take a connection and return data). The dashboard only reads, so it has no schemas. An area's delete rules live in its own service. `core/` holds what every area shares. There's no repository layer, no base CRUD class and no dependency-injection framework: SQLAlchemy Core already separates the code from the database.
- **Frontend:** each feature owns its API hooks and types. The pipeline uses the deals feature's. `components/` holds only UI that two or more features use. Records link to each other, so any change refreshes every query.

**Libraries**, chosen because they are popular and well supported:

| Concern | Library |
|---|---|
| Routing | React Router |
| Server state, caching, optimistic updates | TanStack Query |
| Tables (sort, filter) | TanStack Table |
| Charts | Recharts |
| Drag and drop | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`) |
| Forms and validation | React Hook Form + Zod |
| Accessible dialogs and side panels | Radix UI Dialog |
| Dates | date-fns |
| Icons | Lucide |
| Fonts (offline) | `@fontsource/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource/jetbrains-mono` |
| Backend | FastAPI, Uvicorn, SQLAlchemy Core, Pydantic |
| Dev runner | concurrently |

**Ports and config.** The backend runs on 8000 and the frontend on 5173, and Vite proxies `/api` to the backend. The database path comes from `ACCOUNTABLE_DB`, which defaults to `data/accountable.db`. The proxy's backend port comes from `ACCOUNTABLE_API_PORT`, and Vite's cache folder from `ACCOUNTABLE_VITE_CACHE`. The end-to-end tests set all three, with the database `data/e2e.db` and ports 8001 and 5174.

**Scripts** in the root `package.json`:

- `dev`: runs `dev:api` (Uvicorn on 8000, with reload) and `dev:web` (Vite) with `concurrently --kill-others`, so stopping one stops both.
- `seed`: `uv run python -m app.seed`
- `test`: `node scripts/test-all.mjs`, which runs `test:frontend` (TypeScript check, then Vitest), `test:backend` (pytest), both with at least 80% coverage, and `test:e2e` (Playwright) in turn. It runs every suite even when an earlier one fails, prints a pass or fail summary, and exits non-zero if any suite failed (R-RUN-5). Playwright's `webServer` starts both servers with the test database.
- `check`: `node scripts/check.mjs`, which runs the formatting, lint, complexity, type and secret checks, then every test suite, in the same way as `test`. `check:quick` leaves out the end-to-end tests.
- `format`: fixes the formatting with Prettier and ruff.

`app` is importable from anywhere because uv installs `backend/app` as the project's own package (`uv_build` with `module-root = "backend"`), so uvicorn, pytest and `python -m` need no path settings.

### 2.2 Data model (SQLite via SQLAlchemy Core)

```
organizations  id PK, name, website, industry, notes, created_at, updated_at
contacts       id PK, first_name, last_name, email, phone, job_title,
               organization_id FK → organizations ON DELETE SET NULL,
               status CHECK IN (lead, qualified, customer), created_at, updated_at
deals          id PK, name,
               organization_id FK → organizations ON DELETE SET NULL,
               main_contact_id FK → contacts ON DELETE SET NULL,
               stage CHECK IN (new, qualified, proposal, negotiation, won, lost),
               value INTEGER ≥ 0, probability INTEGER 0–100, close_date DATE,
               furthest_stage CHECK IN (the same stages), position REAL, created_at, updated_at
activities     id PK, type CHECK IN (note, call, email, stage_change, status_change),
               contact_id FK → contacts, deal_id FK → deals,
               description, occurred_at DATETIME, follow_up_date DATE NULL,
               done BOOLEAN, from_stage NULL, to_stage NULL, created_at, updated_at
               CHECK (contact_id IS NOT NULL OR deal_id IS NOT NULL)
```

- Every connection switches on SQLite foreign keys (`PRAGMA foreign_keys = ON`) and write-ahead logging, and waits up to 15 seconds for a lock, so the seed can run while the app does.
- An activity's links aren't cascaded by the database. The delete handlers apply R-DEL-3 and R-DEL-4 in one transaction: they delete the activities that would be left with no link, then set the remaining links to null.
- The order of cards in a column comes from `position`. A drop sets the position to the midpoint of its new neighbours, and the column is renumbered when the gap gets too small. A new deal gets a position below the column's lowest, so it goes at the top.
- `furthest_stage` keeps the furthest open stage the deal has reached, and `won` once it is won.
- Times are local, with no time zone, to the second. A time sent with an offset is converted first.
- The industries list is Software, Manufacturing, Retail, Healthcare, Finance, Logistics, Education, Hospitality, Professional services and Other.

### 2.3 API (JSON, under `/api`)

| Method and path | Purpose |
|---|---|
| `GET /organizations` | list, with contact count, open deal count and open value |
| `POST /organizations` | create |
| `GET /organizations/{id}` | detail, with its contacts and deals |
| `PATCH /organizations/{id}` | update |
| `GET /organizations/{id}/delete-impact` | counts for the delete dialog |
| `DELETE /organizations/{id}` | delete (R-DEL-2) |
| `GET/POST /contacts`, `GET/PATCH/DELETE /contacts/{id}`, `GET /contacts/{id}/delete-impact` | the same for contacts. The detail includes the organization and the deals where they are main contact |
| `GET /contacts/{id}/timeline` | activities, newest first |
| `GET/POST /deals`, `GET/PATCH/DELETE /deals/{id}`, `GET /deals/{id}/delete-impact` | the same for deals. A PATCH that changes the stage applies R-REC-3 |
| `GET /deals/{id}/timeline` | activities, newest first |
| `POST /deals/{id}/move` | `{stage, before_id?, after_id?}`: change stage and position in one go, and return the updated deal and any side effects. `after_id` is the card just above the drop and `before_id` the card just below |
| `POST /activities`, `PATCH /activities/{id}`, `DELETE /activities/{id}` | notes, calls and emails only. System types are refused with a 409 |
| `GET /dashboard` | KPIs, monthly series, forecast (this month and the next 3), funnel, follow-ups and recent activity, in one response |
| `GET /meta` | stages with their probabilities and colors, and the industries list. The frontend keeps its own copy in `lib/stages.ts` and doesn't call this |

A PATCH changes only the fields it is sent. Validation errors return a 422 with errors by field, which the forms show under each field. A record that doesn't exist is a 404. Odd input, such as a null in a required field, the wrong type or a number too big for SQLite, is refused with a 422, never a 500. The rules in each area's `service.py`, and the stage rules in `deals/stages.py`, are plain functions that take a connection, so pytest can test them directly.

### 2.4 Visual design

**Direction.** The look is calm and confident, like a well-kept ledger. Plenty of white space, crisp type, and numbers that line up. Color is saved for meaning (stages, status, alerts) instead of decoration, so the dashboard's colors stand out when they appear.

**Tokens** (`styles/tokens.css`):

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F0F4F5` | `#04232E` | page background, and cards and tinted areas inside panels |
| `--panel` | `#FFFFFF` | `#000000` | panels, cards, tables |
| `--raised` | `#FFFFFF` | `#0B3A4A` | what lifts off a panel: a dragged card, chart tooltips |
| `--hover` | `#F6F9FA` | `#0A1C23` | table rows on hover, a column a card is dragged over |
| `--button-hover` | `#E6EDEF` | `#12303B` | secondary buttons on hover |
| `--control-hover` | `#E1E9EB` | `#0F3C4B` | the stage control on hover |
| `--ink` | `#073B4C` | `#CDD8DB` | text |
| `--ink-muted` | `#4D737F` | `#9DB2B9` | secondary text, column headings |
| `--on-fill` | `#073B4C` | same | text on Sea Green, Marigold, Coral and Sea Mist |
| `--white` | `#FFFFFF` | same | text on Cerulean, Raspberry and the band |
| `--line` | Sea Mist `#CDD8DB` at 60% | Sea Mist at 18% | dividers inside panels, never panel outlines; chart grid lines |
| `--control-line` | `#CDD8DB` | `#3F5F6A` | outlines of inputs and secondary buttons, chart axes |
| `--sea-green` | `#06D6A0` | same | primary buttons, Won, success |
| `--sea-green-hover` | `#05C392` | same | primary buttons on hover |
| `--sea-green-ink` | `#047A5C` | `#4DE3BC` | Sea Green text |
| `--marigold` | `#FFC145` | same | Proposal, expected revenue |
| `--marigold-ink` | `#8A5D00` | `#FFD27A` | Marigold text |
| `--coral` | `#F78C6B` | same | Negotiation |
| `--coral-ink` | `#A8432A` | `#FAAE95` | Coral text |
| `--cerulean` | `#118AB2` | same | focus rings, call icons |
| `--cerulean-ink` | `#0D7698` | `#5BC0E0` | links |
| `--cerulean-fill` | `#0E7A9E` | same | Qualified, behind white text |
| `--raspberry` | `#EF476F` | same | lost bars |
| `--raspberry-fill` | `#D13259` | same | Lost and Delete, behind white text |
| `--raspberry-fill-hover` | `#C42651` | same | Delete on hover |
| `--raspberry-ink` | `#C42651` | `#FF8FA8` | late and overdue text |
| `--raspberry-tint` | `#FDECF0` | `#3A0F1C` | behind late and overdue text |
| `--sea-mist` | `#CDD8DB` | same | New, neutral tags, labels on the band |
| `--count-on-light` | white at 45% | same | the count pill on a column header with Midnight text |
| `--count-on-dark` | black at 15% | same | the count pill on a column header with white text |
| `--late-outline` | Raspberry `#EF476F` at 70% | same | the outline of a late card |
| `--chart-hover` | Sea Mist at 25% | Sea Mist at 10% | the month under the pointer in the won and lost chart |
| `--chart-hover-line` | `#CCCCCC` | `#3F5F6A` | the outline of that month |
| `--band` | `#073B4C` | `#0F5D75` | the Pipeline summary band, the current section, confirmation toasts and selected filter chips, with white and Sea Mist text |
| `--band-late` | `#FF8FA8` | `#FFC7D3` | the late count on the band |
| `--scrim` | `rgb(7 59 76 / 28%)` | `rgb(7 59 76 / 70%)` | over the page, behind side panels and dialogs |
| `--shadow` | `0 1px 2px rgb(7 59 76 / 6%), 0 4px 16px rgb(7 59 76 / 6%)` | `none` | panels: lift without an outline |
| `--shadow-lift` | a larger version of the same | `0 12px 32px rgb(0 0 0 / 60%)` | side panels, dialogs, toasts, a dragged card |

The corner radii are the same in both modes: `--radius-panel` 14px for panels, `--radius-card` 10px for cards, and `--radius-control` 8px for inputs and buttons.

**Light and dark mode.** `tokens.css` is the only place in the frontend that sets a color, and the only place where the two modes differ. Styles, charts, icons and stage colors all use the tokens, with no dark mode rules of their own. The brand's fills are the same in both modes, so a stage always has the same color. In dark mode the panels are black on a lighter page, so the page color marks out cards and tinted areas inside them. Shadows barely show on dark surfaces, so a dragged card and a chart tooltip use `--raised`, and `--scrim` lightens the page behind a dialog so that its black panel stands out.

Text meets WCAG AA contrast (4.5:1) in both modes. Text on a fill follows the brand: Midnight on Sea Green, Marigold, Coral and Sea Mist, white on Cerulean and Raspberry. White on brand Cerulean (about 4.0:1) and Raspberry (about 4.1:1) falls short, so where white text sits on them the fill is a darker shade. `frontend/src/styles/contrast.test.ts` checks every pair at 4.5:1 or more, in each mode. (Bold 14px text doesn't count as large text under WCAG, so bold text on the brand fills isn't enough.)

**Type.**

- Instrument Sans for everything by default: 14px body, 13px table text, 600 weight for headings. Page titles are 28px (22px in the Pipeline band) and panel titles 16px.
- JetBrains Mono, with tabular figures, for money, percentages, counts, dates in tables, and KPI figures (26px).
- Instrument Serif, in italic, only as an accent: the dashboard greeting line ("Friday, 18 December") and the empty-state messages.

**Layout.** Here and below, a white surface is the panel color and Midnight text is the ink color, so both follow the mode. Text on a colored fill doesn't change.

- A white icon rail, 76px wide, runs down the left of every screen. At the top is the Accountable mark (a Sea Green rounded square with a Midnight tick), then the five sections, each a 20px Lucide icon over an 11px label (Home, Orgs, Contacts, Deals, Pipeline). The current section has a rounded square in the band color (Midnight, lighter in dark mode) behind it, with white icon and label.
- The color mode toggle sits at the bottom of the rail, apart from the sections and in the same style. It shows what it switches to: a moon over "Dark" in light mode, and a sun over "Light" in dark mode. Its accessible name is "Switch to dark mode" or "Switch to light mode".
- The content area has a 28 to 32px gutter and a page header with the title on the left. Record pages have their actions on the right of the header, and tables have theirs in the toolbar.
- There are no borders on one edge of panels and no rule lines across the top of the page. The brand forbids both.
- Below 1280px everything tightens so that no screen scrolls sideways down to 1024px: tables narrow their cells, the board narrows its columns, and the dashboard's two lower charts stack.

**Components.**

- **Buttons:**
  - primary: Sea Green fill, Midnight text.
  - secondary: white with Midnight text and a thin outline (`--control-line`), tinted on hover.
  - destructive: Raspberry fill, white text.
  - ghost: icon buttons in table rows.
- **Tags:** pill shapes for stages and statuses, in the stage colors (concern 3).
  - Lead is Sea Mist, Qualified is Cerulean and Customer is Sea Green.
  - Late and Overdue tags are Raspberry text on a light Raspberry tint, with an alert icon.
- **Data table:** a white panel with a toolbar (a search box with an icon, the filter chips, and the Add button on the right). The header row is sticky, with 13px muted headings in sentence case. Rows are 46px high with a hover tint, and number columns are right-aligned in JetBrains Mono. Edit and Delete icons show on row hover and keyboard focus.
- **Side panel form:** slides in from the right, 440px wide, with a sticky footer holding Cancel and Save.
- **Delete dialog:** centred and modal. The title is "Delete {name}?", and the body explains what happens to linked records in plain language.
- **Timeline:** a vertical list with a type icon in a soft round badge. Notes are Sea Mist, calls Cerulean, emails Marigold, stage changes take the new stage's color, and status changes are Sea Green. Each date is right-aligned in mono.
- **Toasts:** at the bottom centre, the band color for a confirmation and Raspberry for an error, with white text.
- **Empty states:** a serif italic line, such as "No activities yet. Log the first call."

**Pipeline board.**

- A Midnight summary band (a lighter Midnight in dark mode), 14px radius, sits across the top: the page title in white on the left, then open deals, late deals (in a light Raspberry), total value and expected revenue in mono, and the "Add deal" button on the right. It's the one large colored surface, used here so that the totals read first. The figures show a dash until the deals have loaded.
- Each column is a white panel. Its header is filled with the stage color and shows the name, a count pill, the total value and, on open stages, the expected revenue in mono. Header text follows the brand: Midnight on Sea Mist, Marigold, Coral and Sea Green, white on Cerulean and Raspberry.
- Cards sit inside the column on the page background color (`--bg`), with a 10px radius: name and value on the first line, organization below, probability and close date at the bottom. A dragged card takes the raised color (`--raised`, white in light mode), tilts slightly and lifts with a larger shadow.
- A late card takes the panel color, with a Raspberry outline, a "Late" tag and a Raspberry close date.
- An empty column says "Drop a deal here".
- The four open columns share the width. Won and Lost are stacked in one 210px column (172px below 1280px), with compact one-line cards. The first 3 show, then a button such as "9 more" that shows the rest and "Show fewer" to fold them away.

**Dashboard.**

- Three columns: the icon rail, the main area, and a white "Today" panel on the right, 380px wide (320px below 1280px).
- The main area starts with the serif greeting line, the "Dashboard" title and the "Add deal" button. Below them is one white panel split into 4 KPI figures (mono, 26px), each with a muted label and a short note, such as "+24% vs November", with the change in Sea Green ink when it's up and Raspberry when it's down.
- Next comes the full-width line chart (R-DASH-2). Revenue won is a solid Sea Green line with dots filled in the panel color. Expected revenue continues as a dashed Marigold line, starting at this month's expected finish, over a faint Marigold band for the coming months. A dashed "Today" line in the ink color marks the current month, and three figures are labelled: this month's revenue won, this month's expected finish (when it's higher than the revenue won), and next month's expected revenue. This month's tooltip shows the revenue won and, when there is any, the revenue still expected.
- Last is a 2-column row: Deals won and lost (R-DASH-3) on the left, and the vertical funnel (R-DASH-4) on the right. The funnel narrows from New at the top to Won, one 50px band per stage in its stage color with the stage name inside. Each band's width at the top is the value that reached that stage, but never under 30%, so its name fits. The figures sit in a column to the right.
- The Today panel has the date and "Today" title, then the Overdue follow-ups (tinted Raspberry, with a Raspberry count), the Next 7 days follow-ups (tinted with the page background), and Recent activity with round type icons.
- Charts have tooltips with exact figures, light horizontal grid lines only (on the line chart), and legends only where there is more than one series.

### 2.5 Mockups

The static mockups in `docs/mockups/` show the design chosen for the dashboard and the pipeline, in light mode, with consistent sample figures and today as 18 Dec 2026. Open the HTML files in a browser, or look at the screenshot beside each one.

| Screen | File | Shows |
|---|---|---|
| Dashboard | `dashboard.html`, `dashboard.png` | KPI figures, revenue won with expected revenue ahead, won and lost bars, the vertical funnel, and the Today panel with follow-ups and recent activity |
| Pipeline | `pipeline.html`, `pipeline.png` | Midnight summary band, columns with stage-colored headers, late cards, a card mid-drag, Won and Lost stacked |

The other screens have no mockup. They follow the layout, tokens and components above, with the icon rail. The mockups load fonts and icons from the internet for convenience. The app bundles them. Where a mockup and this text disagree, the text wins.

### 2.6 Sample data (`backend/app/seed.py`)

The sample data makes every screen look alive the first time the app starts. The seed is deterministic, with `random.Random(42)`, and every date is set relative to the day it runs (concern 11).

- **15 organizations** across 9 industries, with plausible names, websites and notes.
- **40 contacts:** 16 leads, 10 qualified and 14 customers. 3 of them have no organization (freelancers or early leads).
- **30 deals:**
  - 12 Won, 2 in each of the last 6 months including this one, and 5 Lost over the same months.
  - 13 open, spread over New to Negotiation. 10 have close dates from tomorrow to the end of the third month ahead, and 3 are late.
  - Values range from about $2,000 to $120,000.
  - Every won deal's main contact is a customer.
  - Each deal's stage changes up to its current stage are recorded as `stage_change` activities on believable dates, and `furthest_stage` matches them.
- **60 activities** (notes, calls and emails) linked to contacts, deals or both. 15 have a follow-up date: 5 overdue, 6 due from today through the next 7 days, 2 later and 2 done.
- The stage-change and status-change entries come on top of the 60.

### 2.7 Testing

- **pytest** (`backend/tests/`): stage rules (probability reset, the manual probability kept, close date on Won or Lost, customer promotion and its timeline entry, furthest stage), card positions, delete rules for each record type, late detection, expected revenue, the dashboard figures against a small fixture, the seed's counts and invariants, startup and persistence, API validation, and odd values sent to every endpoint. Each test has a temporary database.
- **Vitest** (`frontend/src/**/*.test.ts(x)`): money and date formatting, stage metadata, contrast in both modes, the color mode toggle, the optimistic pipeline moves and totals, table search and sort helpers, the API client, the delete dialog, the deal form, the revenue chart's points and labels, form schemas, and every page and form against a stand-in for the API, including failed loads and saves.
- **Playwright** (`e2e/`, installed Chrome, `channel: "chrome"`):
  - the app opens on the dashboard, and every section has sample data.
  - the dashboard's figures match the API, and its charts, funnel and Today panel are there.
  - add, search, sort, edit and delete in the tables, with a refresh in between, and the contact status filter.
  - record pages and their links.
  - dragging a card between columns, within a column and by keyboard, then a refresh, and a refused move.
  - logging an activity with a follow-up, then seeing it in both timelines and on the dashboard, then marking it done.
  - winning a deal, which sets the close date and the customer status.
  - switching to dark mode, which is remembered after a reload, and back to light.
  - keyboard use, and the reset to sample data.
  - every spec fails on an error or warning in the browser console, unless it expects one.
- **By hand:** passing tests is necessary but isn't enough. Before a change to a screen is called done, use it in a real browser and check it by eye, in both modes, against this spec and the mockups.

---

## Concerns

The decisions and limits behind the design that most need knowing before changing it. Code comments cite them by number.

1. **"One command" needs Node, uv and `npm install` first.** `npm run dev` can't run on a fresh clone. It needs Node.js 24 or later, uv, and one `npm install`. After that, `npm run dev` runs `uv run`, which installs the Python side by itself.
2. **No internet means fonts can't come from Google Fonts at runtime.** The brand names Google Fonts, but the app must work offline, so it bundles the same three fonts through the `@fontsource` npm packages.
3. **Six pipeline stages, five brand colors.** New is Sea Mist (neutral), Qualified is Cerulean, Proposal is Marigold, Negotiation is Coral, Won is Sea Green and Lost is Raspberry. This departs from the brand's color order so that Won can be green and Lost red. Raspberry is also the alert color, so late and overdue items always have a label ("Late", "Overdue" or "2 days overdue") or sit under an "Overdue" heading, and don't rely on color.
4. **"How much value reaches each stage" needs stage history.** A funnel that showed only the value at each stage today would be the same chart as the pipeline. So each deal records the furthest stage it has reached, and the funnel shows, for each stage, the total value of deals that reached it or went past it, Won included. A Lost deal counts up to the stage it reached before it was lost, and one added as Lost counts as having reached New. A deal added at a later stage counts as having passed the stages before it. The furthest stage never goes back, so a deal that was won and then reopened still counts as won in the funnel.
5. **Reopening a Won or Lost deal.** Moving a deal out of Won or Lost keeps its close date, and the user edits the date by hand. A contact who became a customer stays a customer. The stage change still appears in the timeline.
6. **A main contact can stop being "someone at that organization".** A contact can move to another organization, and a deal's organization can be deleted. The rule is checked only when a deal's main contact or organization changes. If the contact moves later, the link stays as it is, and the deal form lists them as "Ana Lee (now at Globex)". If the deal has no organization, the main contact picker lists every contact. Choosing another organization in the form clears a main contact who isn't there, and says so.
7. **Which activities a delete removes.** Stage-change entries are linked only to their deal, so they are deleted with the deal. The "became a customer" entry is linked only to the contact, so it is deleted with the contact. Some history disappears this way, and the delete dialog says how many entries go.
8. **Activity types beyond note, call and email.** The automatic timeline entries have two system types, `stage_change` and `status_change`. These can't be edited, deleted or given a follow-up, and they never appear in the "Log activity" form.
9. **"Today" and dates.** "Today" is the date on the computer Accountable runs on. Close dates and follow-up dates are dates with no time. An activity's "when it happened" is a date and time. The 7-day window covers today and the next 7 days, so a follow-up due today is upcoming, and one due yesterday or earlier is overdue.
10. **Money precision.** Deal values are whole US dollars, stored as integers. Expected revenue is rounded to the nearest dollar for display only.
11. **Sample data that stays alive.** Fixed dates would age: in a few months nothing would be upcoming. So the seed sets every date relative to the day it runs, and uses a fixed random seed so its output is the same for a given date.
12. **Tables search and sort in the browser.** With about 100 records that's instant, and it keeps the API simple. It won't scale to many thousands of rows. Server-side search can come with Supabase later.
13. **Schema changes.** The app creates its tables when the database is new and has no migrations. The first schema change, or the move to Supabase, will need Alembic. The data access layer is written so it can switch from SQLite to Postgres.
14. **The color mode belongs to the browser, not the data.** The choice is kept in the browser's local storage, not in SQLite. It needs no schema change (concern 13), can be read before the page is first drawn, and survives a reset to sample data. Another browser, or cleared browser data, starts in light mode. If the browser blocks storage, the toggle still works, but each page load starts in light mode.
