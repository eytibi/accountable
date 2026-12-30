# Plan: building the Accountable MVP

This plan says how the MVP gets built, in what order, what could go wrong, and how we prove it works. `intent.md`, beside this file, says why, `docs/spec.md` says what, and `docs/mockups/dashboard.html` and `pipeline.html` show how the two main screens look. Requirement IDs such as R-PIPE-3 refer to the spec, and SC1 to SC8 refer to the intent's success criteria. Each phase lists the IDs it delivers, and section 5 maps every spec ID to its phases and its proof.

Written 2026-12-22. Nothing is built yet: the repo holds only docs, the brand skill and course files.

## 1. Files that change

Everything below is new unless it says otherwise.

### 1.1 Repo root

| File | What it's for |
|---|---|
| `package.json` | npm workspace with `frontend/`. Dev tools: `concurrently`, `@playwright/test`. Scripts below |
| `package-lock.json` | Locks npm versions |
| `pyproject.toml` | Python 3.12 project: `fastapi`, `uvicorn[standard]`, `sqlalchemy`, `pydantic`. Dev group: `pytest`, `httpx`. Built with `uv_build`, `module-root = "backend"`, `module-name = "app"`, so uv installs `backend/app` as the package `app` and uvicorn, pytest and `python -m` need no path settings. Pytest settings: tests in `backend/tests` |
| `uv.lock` | Locks Python versions |
| `.python-version` | `3.12`, so uv picks the right Python |
| `playwright.config.ts` | End-to-end setup: tests in `e2e/`, `channel: "chrome"`, 1440×900, one worker, and two `webServer` entries that start the backend on 8001 and Vite on 5174 against a test database |
| `data/.gitkeep` | Keeps the `data/` folder, where `accountable.db` lives (already git-ignored by `*.db`) |

Scripts in the root `package.json`:

| Script | Runs |
|---|---|
| `dev` | `concurrently --kill-others` the two below, with names `api` and `web` |
| `dev:api` | `uv run uvicorn app.main:app --port 8000 --reload --reload-dir backend` |
| `dev:web` | `npm run dev -w frontend` (Vite on 5173) |
| `seed` | `uv run python -m app.seed` |
| `test` | `node scripts/test-all.mjs`: runs the three below in turn, all of them even when one fails, and exits non-zero if any failed |
| `test:frontend` | `npm run test -w frontend`: `tsc --noEmit`, then `vitest run` |
| `test:backend` | `uv run pytest` |
| `test:e2e` | `playwright test` |

No script sets an environment variable inline (`VAR=x cmd`), because that fails on Windows. Test settings go through the Playwright `webServer.env` option and pytest fixtures.

### 1.2 Backend (`backend/`)

| File | What it's for |
|---|---|
The code is grouped by business area (spec 2.1, "Code layout"). Every area folder has the same files: `router.py` for HTTP only, `schemas.py` for Pydantic models with field validation, and `service.py` for plain functions that take a connection and return data. Each folder also has an empty `__init__.py`.

| File | What it's for |
|---|---|
| `backend/app/main.py` | FastAPI app under `/api`, includes each area's router, 422 error shape by field, startup that creates and seeds an empty database (R-RUN-3) |
| `backend/app/core/db.py` | Engine, `PRAGMA foreign_keys = ON` on every connection, the `ACCOUNTABLE_DB` setting (default `data/accountable.db`, resolved from the repo root, not the working directory), `create_all` |
| `backend/app/core/tables.py` | The four tables (spec 2.2) on one `MetaData`, so Alembic has one place to look later |
| `backend/app/core/clock.py` | `today()` and `now()`, the one place the app reads the clock, so tests can fix the date |
| `backend/app/organizations/` | CRUD, list counts and open value, detail, delete impact and delete (R-DEL-2) |
| `backend/app/contacts/` | CRUD, detail, delete impact and delete (R-DEL-3) |
| `backend/app/deals/` | CRUD, detail, `move`, delete impact and delete (R-DEL-4), and `GET /meta` (stages and industries) |
| `backend/app/deals/stages.py` | Stage list and probabilities, `apply_stage_change` (R-REC-3), furthest stage, late, expected revenue, card positions |
| `backend/app/activities/` | Create, edit, delete (refusing system types), timelines |
| `backend/app/dashboard/` | `router.py` and `service.py`: all dashboard figures as plain functions (R-DASH-1 to R-DASH-6). No `schemas.py` until it's needed |
| `backend/app/seed.py` | Sample data generator and `python -m` entry point (spec 2.6, R-RUN-4) |
| `backend/tests/conftest.py` | Temporary database per test, fixed "today" (Fri 18 Dec 2026), `TestClient`, small record factories |
| `backend/tests/test_*.py` | See section 4 |

### 1.3 Frontend (`frontend/`)

| File | What it's for |
|---|---|
| `frontend/package.json` | React, Vite, TypeScript, and the libraries in spec 2.1; dev: Vitest, jsdom, Testing Library |
| `frontend/vite.config.ts` | `/api` proxy to `http://localhost:${ACCOUNTABLE_API_PORT ?? 8000}`, so the test Vite can point at 8001. Vitest config |
| `frontend/tsconfig.json`, `index.html` | Standard Vite setup |
| `src/main.tsx` | Entry point |
| `src/app/` | `App.tsx`, routes, `IconRail`, query client |
| `src/styles/tokens.css`, `global.css`, `fonts.ts` | Tokens (spec 2.4), base styles, `@fontsource` imports |
| `src/lib/money.ts`, `dates.ts`, `stages.ts` | Formatting (R-GEN-4, R-GEN-5) and stage metadata: names, colors, probabilities |
| `src/api/client.ts` | Typed fetch wrapper that turns a 422 into field errors. The only shared API file |
| `src/components/` | Shared UI used by two or more features: `PageHeader`, `Panel`, `Button`, `Tag`, `DataTable`, `SidePanel`, `DeleteDialog`, `Toast`, `EmptyState`, `Field` |
| `src/features/organizations/` | `api.ts`, table, form, `schema.ts`, record page |
| `src/features/contacts/` | `api.ts`, table with status chips, form, `schema.ts`, record page |
| `src/features/deals/` | `api.ts`, table, form, `schema.ts`, record page with the stage control |
| `src/features/activities/` | `api.ts`, `Timeline`, `LogActivityForm`, `FollowUpItem`, `schema.ts` |
| `src/features/pipeline/` | `Board`, `Column`, `WonLostColumn`, `DealCard`, `board.ts` (pure move and totals logic). Uses `deals/api.ts` |
| `src/features/dashboard/` | `api.ts`, `KpiPanel`, `RevenueChart`, `WonLostChart`, `Funnel`, `TodayPanel` |

Each feature's `api.ts` holds its response types and its TanStack Query hooks, written by hand. Generating the types from FastAPI's OpenAPI schema (`openapi-typescript`) is an option for later, if the two sides start to drift.
| `src/**/*.test.ts(x)` | See section 4 |

### 1.4 End-to-end (`e2e/`)

| File | What it's for |
|---|---|
| `e2e/global-setup.ts` | Deletes the old test database and runs the seed against it, so every run starts from the same sample data |
| `e2e/fixtures.ts` | Built in Phase 0, so every spec uses it from the start. A `test` that fails on any console error or warning (R-GEN-2) and helpers: unique names, a pointer drag for dnd-kit |
| `e2e/*.spec.ts` | See section 4 |

### 1.5 Docs

| File | Change |
|---|---|
| `docs/STATUS.md` | A line per finished phase, and a "How to run" section (install Node 24+ and uv once, then `npm install && npm run dev`, `npm run seed`, `npm test`) |
| `docs/spec.md` | Only if a gap in section 3 is settled differently from what this plan assumes |

`README.md` stays as it is.

## 2. Order of work

Each phase ends with `npm test` passing and a line in `docs/STATUS.md`. A phase's end-to-end specs are written in that phase, not saved for the end.

### Phase 0: Skeleton

1. Root `package.json`, `pyproject.toml` with `uv add`, `.python-version`, `data/.gitkeep`.
2. Vite React TypeScript app in `frontend/`, with Vitest and one trivial test.
3. FastAPI app with `GET /api/meta` and one trivial pytest.
4. `playwright.config.ts` with both test servers, `e2e/fixtures.ts` with the console fixture, and one spec that opens the app through it.
5. `npm run dev` starts both, and `npm test` runs all three suites.
6. Check that `npm test` fails: make one test fail in each suite in turn, run `npm test`, confirm it exits with a non-zero code, then undo the change. Record the result in `docs/STATUS.md`.

**Delivers:** R-RUN-1, R-RUN-5, R-GEN-2 (the console fixture).

**Done when:** a fresh clone runs `npm install && npm run dev` and `npm test` on this Mac, and step 6 shows each suite's failure stops `npm test`. The Windows-safe scripts are checked by reading them, since there's no Windows machine here.

### Phase 1: Data model and rules (backend only)

1. `core/db.py`, `core/tables.py`, `core/clock.py`: the four tables, constraints and the foreign keys pragma.
2. `deals/stages.py`: probabilities, `apply_stage_change` with all its side effects, furthest stage, late, expected revenue, positions (midpoint, top of column, renumbering).
3. The delete impact counts and delete transactions, each in its area's `service.py`.

**Delivers:** R-DATA-1, R-REC-1 to R-REC-6, R-DEL-1 to R-DEL-4 (counts and transactions), R-PIPE-3 and R-PIPE-5 (positions), R-DASH-4 (furthest stage).

**Done when:** `test_stages.py`, `test_positions.py` and `test_deletes.py` pass.

### Phase 2: API

1. Each area's `schemas.py`, the rest of its `service.py`, and its `router.py`, for the API in spec 2.3, including `delete-impact`, `timeline` and `POST /deals/{id}/move`.
2. The 422 shape by field. 409 for editing or deleting a system activity.
3. `dashboard/service.py` and `GET /dashboard`: KPIs, the 6-month series, the forecast for the rest of this month and the next 3, the funnel, follow-ups and recent activity.

**Delivers:** R-DATA-1, R-REC-3 (PATCH and move), R-DEL-1 to R-DEL-5 (`delete-impact` and the delete endpoints), R-TBL-4 (list counts and values), R-PAGE-1, R-PAGE-2, R-PAGE-4 (detail and timeline data), R-PIPE-3 (`move`), R-DASH-1 to R-DASH-6 (figures).

**Done when:** the API tests pass. The frontend isn't involved yet.

### Phase 3: Sample data and startup

1. `seed.py` with `random.Random(42)` and dates relative to `clock.today()`. It deletes and reloads rows in one transaction, and never deletes the database file.
2. Startup creates the tables and seeds when the database is new or empty.
3. `npm run seed` works with the app running.

**Delivers:** R-RUN-3, R-RUN-4.

**Done when:** `test_seed.py` and `test_startup.py` pass and `npm run dev` serves seeded data at `/api/dashboard`.

### Phase 4: Frontend foundation

1. Tokens, global styles and bundled fonts, with the contrast check from spec 2.4 (see risk 9).
2. App shell: the icon rail and routes for the five sections and three record pages, with placeholder pages.
3. `lib/` formatting and stage metadata, `api/` client and hooks.
4. Components: `Button`, `Tag`, `Panel`, `SidePanel`, `DeleteDialog`, `Toast`, `EmptyState`, `Field`, and `DataTable` on TanStack Table with search and 3-click sort.

**Delivers:** R-RUN-2 (bundled fonts and icons), R-TBL-1, R-TBL-2, R-TBL-3, R-TBL-5, R-TBL-6 (`DataTable`), R-DEL-1 (`DeleteDialog`), R-GEN-3 to R-GEN-6.

**Done when:** the Vitest tests for `lib/`, the table helpers and `DeleteDialog` pass, and `e2e/shell.spec.ts` passes.

### Phase 5: Tables, forms and record pages

1. Organizations: table, side panel form, delete dialog, record page with its contacts and deals.
2. Contacts: the same, plus the status chips with counts.
3. Deals: the same, plus the late tag, the main contact picker limited to the organization, and the stage control on the record page.
4. Activities: the timeline on contact and deal pages, the "Log activity" form, edit, delete and "Mark done".

**Delivers:** R-REC-3 (deal form and stage control), R-REC-5 (late tag), R-DEL-1 to R-DEL-5 (screens), R-TBL-1 to R-TBL-4, R-PAGE-1 to R-PAGE-5, R-GEN-3, R-GEN-6.

**Done when:** the form schema tests and `e2e/organizations`, `contacts`, `deals`, `record-pages`, `activities` and `win-deal` specs pass.

### Phase 6: Pipeline

1. `board.ts`: pure functions for moving a card, the neighbours it lands between, and the board and column totals.
2. Board with dnd-kit: four open columns, the stacked Won and Lost column, pointer and keyboard sensors.
3. Optimistic move with TanStack Query: totals update on drop, then roll back and show a toast if the server refuses.
4. The summary band, the "+" per column, late cards.

**Delivers:** R-PIPE-1 to R-PIPE-5, R-GEN-6 (keyboard drag).

**Done when:** `board.test.ts` and `e2e/pipeline.spec.ts` pass, including a refresh after each kind of drop.

### Phase 7: Dashboard

1. The KPI panel, the revenue line with the dashed forecast and the Today marker, the won and lost bars, the vertical funnel (Recharts where it fits, SVG for the funnel shape if Recharts' funnel can't match the mockup).
2. The Today panel: overdue, next 7 days, recent activity, and "Mark done".
3. Refetch whenever the dashboard is opened (R-DASH-7).

**Delivers:** R-DASH-1 to R-DASH-7.

**Done when:** `e2e/dashboard.spec.ts` passes and the screen matches `docs/mockups/dashboard.png` by eye.

### Phase 8: Finish and manual pass

1. Keyboard checks (R-GEN-6) and 1024 px and 1280 px widths (R-GEN-1). The console fixture has run in every spec since Phase 0; here the manual pass also watches the console on each page.
2. `e2e/reset.spec.ts` and the restart check.
3. The manual pass (SC8): every section and action in a real browser through the Playwright MCP, each screen checked against the spec and mockups. Fix what it finds.
4. `docs/STATUS.md`: "How to run", and the result of the manual pass.

**Delivers:** R-RUN-1 and R-RUN-2 (fresh-clone and offline checks), R-RUN-4 (`reset.spec.ts`), R-GEN-1, R-GEN-2 (manual pass), R-GEN-6 (`keyboard.spec.ts`).

## 3. Risks

| # | Risk | What we do about it |
|---|---|---|
| 1 | **Drag and drop is the hardest part.** Exact drop positions, a stacked Won and Lost column with two drop targets, keyboard dragging, and optimistic totals that roll back all meet in one screen. | Keep the move logic in pure functions (`board.ts`, the positions in `deals/stages.py`) with unit tests, so the React part only wires dnd-kit to them. Build Won and Lost as two separate droppables inside one grid cell. |
| 2 | **Playwright drags don't trigger dnd-kit.** `locator.dragTo` sends HTML5 drag events, and dnd-kit listens for pointer events with an activation distance. | A helper in `e2e/fixtures.ts` drives `page.mouse` with `down`, several `move` steps and `up`. A keyboard drag test runs too, which doesn't depend on pointer timing. |
| 3 | **End-to-end tests change shared data.** One spec's edits can break another's expectations. | One worker. Global setup reseeds once per run. Each spec creates its own records with unique names and only checks those, or reads expected figures from the API instead of hard-coding them. |
| 4 | **"Today" moves.** Tests that run near midnight or at a month's start can flip "late", "overdue" or "this month". The seed's relative dates make the sample data different every day. | Backend reads the date only through `core/clock.py`, and pytest fixes it to 18 Dec 2026. End-to-end tests never hard-code dates or totals from the seed. The browser and the backend run on the same computer, so they agree on the local date. |
| 5 | **Seed on the 1st of a month.** "Won this month" may have only today to place deals on, and "every month has won revenue" may be thin. | The seed places this month's wins on dates from the 1st to today, which always includes today. `test_seed.py` runs the seed for several dates, including a 1st and a 31st. |
| 6 | **The funnel definition is easy to get wrong.** Lost deals, deals added at a later stage, and reopened deals all touch `furthest_stage`. | Unit tests for each case in concern 4 and concern 5, and a dashboard test that checks the funnel against a hand-built fixture. |
| 7 | **Console warnings fail R-GEN-2.** Known sources: Recharts `ResponsiveContainer` measuring 0 width on first render, Radix Dialog without a description, React Router future-flag warnings, and React keys. | The console fixture fails any test that logs an error or warning, so they're caught in the phase that adds them. Give charts a fixed height, give every dialog a description, and opt in to the router's future flags. |
| 8 | **Running the seed while the app runs.** SQLite can lock, and Windows can't delete an open file. | The seed deletes rows and reloads them in one transaction, and never removes the file. `test_startup.py` runs it while another connection is open. |
| 9 | **Brand colors miss WCAG AA for small text.** White on Cerulean is about 4.0:1 and white on Raspberry about 4.1:1, under the 4.5:1 that spec 2.4 asks for. That affects the Qualified and Lost tags and column headers, and the Delete button. | Make the text on those fills bold and at least 14px, which only needs 3:1, or use a slightly darker fill shade for small tags. Decide in Phase 4 and record it in the spec. |
| 10 | **Cross-platform start.** `concurrently` must stop both servers on Ctrl+C, and `uvicorn --reload` must not watch `node_modules`. | `--kill-others` and `--reload-dir backend`. No shell-only syntax in scripts. Windows is checked by review only, so say so in `docs/STATUS.md`. |
| 11 | **Test ports clash with the running app.** | Tests use 8001 and 5174, with `reuseExistingServer: false`, so they never attach to the app in use. |
| 12 | **Gaps in the spec found while planning.** | This plan assumes the answers below. If any is wrong, change the spec before the phase that needs it. |

The spec gaps in risk 12:

- **`GET /dashboard` lists "stage totals"** in spec 2.3, but the dashboard no longer shows them. Plan: leave them out. The pipeline works its totals out from the deals.
- **R-PIPE-5 gives every column a "+"**. Plan: the open stages only. Adding a deal straight into Won or Lost isn't a normal action, and the deal form can still do it.
- **Changing a deal's organization in the edit form** when its main contact belongs to the old one. Plan: the form clears the main contact and says so, in line with concern 6.
- **R-DASH-1 says "tiles"** but spec 2.4 and the mockup show one panel with 4 figures. Plan: one panel, as in the mockup.

## 4. Proof

Every requirement is proved by at least one automated test, except R-RUN-1, R-RUN-2, R-RUN-5 and R-GEN-1, which the checks in 4.4 prove, and SC7 and the eye checks in SC8, which the manual pass proves.

### 4.1 Backend unit and API tests (pytest, `backend/tests/`)

All run against a temporary SQLite file with "today" fixed at Fri 18 Dec 2026. Test files are named after the area or the rule they cover. `test_deletes.py` stays one file because each delete changes records in other areas, so its tests read best side by side.

| File | What it proves | Requirements |
|---|---|---|
| `test_stages.py` | A new deal takes its stage's probability. A stage change resets the probability, adds a "Moved from X to Y" activity, updates the furthest stage, and sets the close date to today on Won or Lost. Won promotes the main contact to customer with a `status_change` entry, and doesn't repeat it for an existing customer. A hand-set probability is kept until the stage changes. Reopening keeps the close date and the customer. Late and open are worked out correctly, with a deal due today not late. Expected revenue rounds only for display. | R-REC-2 to R-REC-6, concerns 4, 5 |
| `test_positions.py` | A drop between two cards gets the midpoint. A drop at the top or bottom of a column works. A new deal goes above the lowest position. The column is renumbered when the gap gets too small, and the order is kept. | R-PIPE-3, R-PIPE-5 |
| `test_deletes.py` | Deleting an organization keeps its contacts and deals with no organization. Deleting a contact clears deals' main contact, deletes its contact-only activities and keeps shared ones on the deal. Deleting a deal deletes its deal-only activities, stage changes included, and keeps shared ones on the contact. The impact counts match. | R-DEL-1 to R-DEL-4, concern 7 |
| `test_organizations.py` | Create, list with contact count, open deal count and open value, detail, update, delete. Name required. `https://` added to a bare website. Industry must be in the list. | R-REC table, R-PAGE-1, R-TBL-4 |
| `test_contacts.py` | The same CRUD. First and last name required. Bad email refused with a 422 on that field. Organization optional. Status defaults to lead. Detail includes the organization and their deals. | R-REC table, R-PAGE-2 |
| `test_deals.py` | The same CRUD. Organization required when adding but not when editing. Value a whole number ≥ 0. Probability 0 to 100. A main contact from another organization is refused. A PATCH that changes the stage applies the stage rules. `move` changes stage and position together and returns the side effects. A move to an unknown stage is refused. | R-REC table, R-REC-3, R-PIPE-3 |
| `test_activities.py` | Create with a contact, a deal or both; neither is refused. System types can't be created, edited or deleted (409). Follow-up and done can be set. Timelines list newest first, and an activity linked to both shows in both. | R-REC table, R-DEL-5, R-PAGE-4, R-PAGE-5 |
| `test_dashboard.py` | Against a small hand-built fixture: open pipeline value and count, expected revenue, won this month with the change from last month, 6-month win rate, revenue won per month, the forecast for the rest of this month (from today) and the next 3 months, without late deals, won and lost counts per month, the funnel by furthest stage, follow-ups split at yesterday, today and today + 7, done ones left out, and the 10 most recent activities. | R-DASH-1 to R-DASH-6 |
| `test_seed.py` | About 15, 40, 30 and 60 records. Every stage present, 3 late deals, about 12 won and 5 lost, won revenue in each of the last 6 months, every won deal's main contact a customer, `furthest_stage` matching the stage-change history, overdue and upcoming follow-ups present. The same output twice for the same date. Run for several dates, including a 1st and a 31st. | R-RUN-4, spec 2.6 |
| `test_timestamps.py` | For each of the four record types: create sets `created_at` and `updated_at`, an update changes `updated_at` and leaves `created_at` alone. The clock is moved forward between the two through `core/clock.py`. | R-REC-1 |
| `test_startup.py` | A missing or empty database is created and seeded. A database with data isn't touched. Data written through one engine is there through a new one, which stands in for a restart. The seed works while another connection is open. Foreign keys are on. | R-RUN-3, R-RUN-4, R-DATA-1 |

### 4.2 Frontend unit tests (Vitest, `frontend/src/`)

| File | What it proves | Requirements |
|---|---|---|
| `lib/money.test.ts` | `$48,500`, `$0`, short forms `$1.2M` and `$72.3k` with the full amount kept for the hover text. | R-GEN-4 |
| `lib/dates.test.ts` | `18 Dec 2026`, "in 3 days", "today", "2 days overdue", late detection against a given today. | R-GEN-5, R-REC-5 |
| `lib/stages.test.ts` | Stage order, probabilities, colors and text colors match the spec. | R-REC-2, concern 3 |
| `components/DataTable/table.test.ts` | Search matches any text column without regard to case. Sort cycles ascending, descending, default. Default orders per table. An empty result offers to clear. | R-TBL-1, R-TBL-2, R-TBL-5, R-TBL-6 |
| `components/DeleteDialog.test.tsx` | The message names the record and gives the right counts for an organization, a contact and a deal, and focus stays in the dialog. | R-DEL-1, R-GEN-6 |
| `features/*/schema.test.ts` | Each form's Zod schema accepts good input and gives the right message per field for bad input: required fields, email, website, value, probability, at least one link on an activity. | R-REC table, R-GEN-3 |
| `features/deals/DealForm.test.tsx` | Choosing a stage fills in its probability, which can still be changed. Changing the organization clears a main contact from the old one. | R-REC-3, concern 6 |
| `features/pipeline/board.test.ts` | Moving a card within a column and to another column gives the right order and the right `before_id` and `after_id`. Board and column counts, totals and expected revenue update after a move, and a rollback restores them exactly. | R-PIPE-3, R-PIPE-4 |
| `api/client.test.ts` | A 422 becomes errors by field. A network error becomes a message for the toast. | R-GEN-3, R-PIPE-4 |

### 4.3 End-to-end tests (Playwright, `e2e/`)

All run in installed Chrome at 1440×900 against the test servers and a freshly seeded test database. Every test uses the console fixture, so any console error or warning fails it (R-GEN-2).

| Spec | What it does | Proves |
|---|---|---|
| `shell.spec.ts` | Opens `/` and lands on the dashboard. Visits each section from the icon rail and finds sample data on each. | SC1, R-RUN-3 |
| `organizations.spec.ts` | Adds an organization, finds it by searching, sorts by a column both ways, edits it, refreshes and finds the change. Deletes an organization with contacts and deals, checks the dialog's counts, and finds those contacts and deals still there with no organization. | SC2, R-TBL-1 to R-TBL-3, R-DEL-1, R-DEL-2 |
| `contacts.spec.ts` | The same for a lead and a customer. Filters by each status chip and checks the counts. Deletes a contact who is a deal's main contact and finds the deal kept. | SC2, SC3, R-TBL-4, R-DEL-3 |
| `deals.spec.ts` | The same for a deal. A late deal shows the "Late" tag. Deletes a deal that has an activity shared with a contact and finds that activity still on the contact. | SC2, R-TBL-4, R-REC-5, R-DEL-4 |
| `record-pages.spec.ts` | Opens an organization and finds its contacts and deals. Opens a contact and finds their organization and deals. Opens a deal and finds its organization, main contact and expected revenue. Follows each link. | SC3, R-PAGE-1 to R-PAGE-3 |
| `activities.spec.ts` | Logs a call with a follow-up due tomorrow on a contact, linked to a deal. Finds it at the top of both timelines. Finds it under "Next 7 days" on the dashboard, marks it done there, and finds it gone. Edits and deletes a note. Changes a deal's stage and finds the "Moved from" entry in its timeline and in recent activity. | SC5, R-PAGE-4, R-PAGE-5, R-DASH-5, R-DASH-6 |
| `pipeline.spec.ts` | Drags a card to the next column: the column totals and the board total change before the API answers (the move request is held back), and the deals list shows the new stage and probability. Drags a card higher in its own column. Refreshes and finds both where they were dropped. Moves a card with the keyboard. Makes the API refuse a move and finds the card back with an error toast. Adds a deal from a column's "+" and finds it at the top of that column. A late card stands out. | SC4, R-PIPE-1 to R-PIPE-5, R-GEN-6 |
| `win-deal.spec.ts` | Reads the dashboard's "Won this month", marks a deal won from its page, finds today as its close date and its main contact as a customer with the timeline entry, and finds "Won this month" up by the deal's value. | SC6, R-REC-3, R-DASH-7 |
| `dashboard.spec.ts` | Compares the KPI figures on screen with `GET /api/dashboard`. Finds the line chart, the bar chart and the funnel with their labels, and the overdue and upcoming groups. | SC6, SC7 (in part), R-DASH-1 to R-DASH-5 |
| `reset.spec.ts` | Adds a record, runs the seed against the test database, refreshes, and finds the record gone and the sample data back. | SC2, R-RUN-4 |
| `keyboard.spec.ts` | Reaches the rail, a table row's actions, the side panel form and the delete dialog with Tab, and checks focus stays in open dialogs. Checks Late and Overdue have a text label, not only a color. | R-GEN-6 |

### 4.4 Checks that aren't automated tests

- **Start from a fresh clone:** `npm install && npm run dev`, open `http://localhost:5173`, land on the dashboard (SC1, R-RUN-1). Then stop and restart the app and find earlier changes still there (SC2, the restart part).
- **`npm test` fails when a test fails (Phase 0, step 6):** one deliberately failing test in each suite in turn gives a non-zero exit code (R-RUN-5). This can't be a test inside `npm test` itself.
- **Offline:** with the network off, the app looks the same, fonts included (R-RUN-2).
- **Widths:** each screen at 1440, 1280 and 1024 px (R-GEN-1).
- **Manual pass (SC8):** every section and action in a real browser through the Playwright MCP, each screen compared by eye with the spec and the two mockups, the console checked on each page. The result goes in `docs/STATUS.md`.

## 5. Traceability

Every requirement ID in `docs/spec.md` section 1, with the phases that deliver it and its proof from section 4. Where several phases are listed, the first builds the logic and the later ones add the API or the screen. When an ID is added to the spec, add a row here, and the check below catches it if you forget.

**How it's checked:** a short script takes every bold `R-…` ID from `docs/spec.md` and looks for each one in this file, counting ranges such as "R-DASH-1 to R-DASH-5" as covering every ID in between. Run it whenever the spec or this plan changes. On 2026-12-22 it found all 46 IDs.

| Spec ID | What it requires | Phase(s) | Proof |
|---|---|---|---|
| R-RUN-1 | `npm run dev` starts both servers | 0, 8 | Fresh-clone check (4.4) |
| R-RUN-2 | Works offline, fonts included | 4, 8 | Offline check (4.4) |
| R-RUN-3 | A new or empty database is created and seeded | 3 | `test_startup.py`, `shell.spec.ts` |
| R-RUN-4 | `npm run seed` resets the data | 3, 8 | `test_seed.py`, `test_startup.py`, `reset.spec.ts` |
| R-RUN-5 | `npm test` runs all suites and fails on any failure | 0 | Phase 0 step 6 (4.4) |
| R-DATA-1 | Every change is saved before the API responds | 1, 2 | `test_startup.py`, refresh steps in the table specs |
| R-REC-1 | Created and updated times on every record | 1 | `test_timestamps.py` |
| R-REC-2 | Stage probabilities | 1 | `test_stages.py`, `stages.test.ts` |
| R-REC-3 | What a stage change does | 1, 2, 5 | `test_stages.py`, `test_deals.py`, `DealForm.test.tsx`, `win-deal.spec.ts` |
| R-REC-4 | A probability set by hand is kept | 1 | `test_stages.py` |
| R-REC-5 | Late deals | 1, 5 | `test_stages.py`, `dates.test.ts`, `deals.spec.ts` |
| R-REC-6 | Open deals and expected revenue | 1 | `test_stages.py` |
| R-DEL-1 | The delete dialog shows counts | 1, 2, 4, 5 | `test_deletes.py`, `DeleteDialog.test.tsx`, `organizations.spec.ts` |
| R-DEL-2 | Deleting an organization unlinks its records | 1, 2, 5 | `test_deletes.py`, `organizations.spec.ts` |
| R-DEL-3 | Deleting a contact | 1, 2, 5 | `test_deletes.py`, `contacts.spec.ts` |
| R-DEL-4 | Deleting a deal | 1, 2, 5 | `test_deletes.py`, `deals.spec.ts` |
| R-DEL-5 | Deleting an activity asks first; system activities can't be deleted | 2, 5 | `test_activities.py`, `activities.spec.ts` |
| R-TBL-1 | Search | 4, 5 | `table.test.ts`, the table specs |
| R-TBL-2 | Sort by clicking headings | 4, 5 | `table.test.ts`, `organizations.spec.ts` |
| R-TBL-3 | Add, edit and delete from the table | 4, 5 | The table specs |
| R-TBL-4 | Columns and status chips | 2, 5 | `test_organizations.py`, `contacts.spec.ts`, `deals.spec.ts` |
| R-TBL-5 | Default orders | 4 | `table.test.ts` |
| R-TBL-6 | Empty results offer to clear | 4 | `table.test.ts` |
| R-PAGE-1 | Organization page | 2, 5 | `test_organizations.py`, `record-pages.spec.ts` |
| R-PAGE-2 | Contact page | 2, 5 | `test_contacts.py`, `record-pages.spec.ts` |
| R-PAGE-3 | Deal page and its stage control | 5 | `record-pages.spec.ts` |
| R-PAGE-4 | Timeline | 2, 5 | `test_activities.py`, `activities.spec.ts` |
| R-PAGE-5 | Log activity form | 5 | `test_activities.py`, `activities.spec.ts` |
| R-PIPE-1 | Column layout with Won and Lost stacked | 6 | `pipeline.spec.ts` |
| R-PIPE-2 | Card contents | 6 | `pipeline.spec.ts` |
| R-PIPE-3 | Drag to change stage and place, saved | 1, 2, 6 | `test_positions.py`, `test_deals.py`, `board.test.ts`, `pipeline.spec.ts` |
| R-PIPE-4 | Totals update at once; a refused move rolls back | 6 | `board.test.ts`, `client.test.ts`, `pipeline.spec.ts` |
| R-PIPE-5 | "+" per column; the new deal goes at the top | 1, 6 | `test_positions.py`, `pipeline.spec.ts` |
| R-DASH-1 | KPI figures | 2, 7 | `test_dashboard.py`, `dashboard.spec.ts` |
| R-DASH-2 | Revenue line with the forecast | 2, 7 | `test_dashboard.py`, `dashboard.spec.ts` |
| R-DASH-3 | Won and lost bars | 2, 7 | `test_dashboard.py`, `dashboard.spec.ts` |
| R-DASH-4 | Vertical funnel | 1, 2, 7 | `test_stages.py`, `test_dashboard.py`, `dashboard.spec.ts` |
| R-DASH-5 | Follow-ups | 2, 7 | `test_dashboard.py`, `activities.spec.ts`, `dashboard.spec.ts` |
| R-DASH-6 | Recent activity | 2, 7 | `test_dashboard.py`, `activities.spec.ts` |
| R-DASH-7 | Figures come from the backend and refresh on opening | 7 | `win-deal.spec.ts` |
| R-GEN-1 | Light mode, 1024 to 1440 px wide | 8 | Widths check (4.4) |
| R-GEN-2 | No console errors or warnings | 0, 8 | Console fixture in every e2e spec from Phase 0, manual pass |
| R-GEN-3 | Form validation and toasts | 4, 5 | `schema.test.ts` files, `client.test.ts` |
| R-GEN-4 | Money format | 4 | `money.test.ts` |
| R-GEN-5 | Date format | 4 | `dates.test.ts` |
| R-GEN-6 | Keyboard use and focus | 4, 5, 6, 8 | `keyboard.spec.ts`, `DeleteDialog.test.tsx`, `pipeline.spec.ts` |
