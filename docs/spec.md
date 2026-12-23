# Spec: the Accountable MVP

This spec turns `docs/intent.md` into requirements and a design that can be built and tested. It follows `docs/TECH_STACK.md` and the brand skill (`.claude/skills/brand/SKILL.md`). Where the intent leaves something open, this spec makes a decision and marks it **Decision**. The concerns below are those decisions, plus the risks, that most need a second look before building starts.

## Concerns

1. **"One command" needs Node, uv and `npm install` first.** Someone non-technical can't run `npm run dev` on a fresh clone. They need Node.js 24 or later, uv, and one `npm install`. **Decision:** `docs/STATUS.md` documents a two-step start: install Node and uv once, then `npm install && npm run dev`. `npm run dev` runs `uv run`, which installs the Python side by itself. If the intent means one command from a fresh clone with nothing installed, the stack can't deliver that.
2. **No internet means fonts can't come from Google Fonts at runtime.** The brand names Google Fonts, but the app must work offline. **Decision:** the app bundles the same three fonts through the `@fontsource` npm packages, so they work offline.
3. **Six pipeline stages, five brand colors.** The brand's color order is Sea Green, Marigold, Coral, Cerulean, then Raspberry. Raspberry is also the alert color, which late deals and overdue follow-ups need. **Decision:** New is Sea Mist (neutral), Qualified is Cerulean, Proposal is Marigold, Negotiation is Coral, Won is Sea Green and Lost is Raspberry. Late and overdue items also use Raspberry, but always with a label ("Late", "Overdue") and an icon, so they don't rely on color. This departs from the brand's color order so that Won can be green and Lost red.
4. **"How much value reaches each stage" needs stage history.** A funnel that shows only the value at each stage today would be the same chart as the pipeline. **Decision:** each deal records the furthest open stage it has reached. The funnel shows, for each stage, the total value of deals that reached it or went past it, Won included. A Lost deal counts up to the stage it reached before it was lost. A deal added at a later stage counts as having passed the stages before it.
5. **Reopening a Won or Lost deal is not covered by the intent.** **Decision:** moving a deal out of Won or Lost keeps its close date. The user edits the date by hand. A contact who became a customer stays a customer. The stage change still appears in the timeline.
6. **A main contact can stop being "someone at that organization".** A contact can move to another organization, and a deal's organization can be deleted. **Decision:** the rule is checked only when a deal's main contact or organization is set. If the contact moves later, the link stays as it is. If the deal has no organization, the main contact picker lists every contact.
7. **Which activities a delete removes.** Stage-change entries are linked only to their deal, so they are deleted with the deal. The "became a customer" entry is linked only to the contact, so it is deleted with the contact. This follows the intent's rule but means some history disappears. The delete dialog says so.
8. **Activity types beyond note, call and email.** The automatic timeline entries need their own types. **Decision:** activities also have two system types, `stage_change` and `status_change`. These can't be edited, deleted or given a follow-up, and they never appear in the "Log activity" form.
9. **"Today" and dates.** **Decision:** "today" is the date on the computer Accountable runs on. Close dates and follow-up dates are dates with no time. An activity's "when it happened" is a date and time. The 7-day window covers today and the next 7 days, so a follow-up due today is upcoming, and one due yesterday or earlier is overdue.
10. **Money precision.** **Decision:** deal values are whole US dollars, stored as integers and shown as `$48,500`. Expected revenue is rounded to the nearest dollar for display only.
11. **Sample data that stays alive.** If the sample dates were fixed, the data would age: in a few months nothing would be upcoming. **Decision:** the seed sets every date relative to the day it runs, and uses a fixed random seed so its output is the same for a given date.
12. **Tables search and sort in the browser.** With about 100 records that's instant, and it keeps the API simple. It won't scale to many thousands of rows. Server-side search can come with Supabase later.
13. **Schema changes later.** The MVP creates its tables when the database is new and has no migrations. The first schema change after the MVP, or the move to Supabase, will need Alembic. The data access layer is written so it can switch from SQLite to Postgres.

---

## 1. Requirements

Each requirement has an ID so that tests and `docs/STATUS.md` can refer to it.

### 1.1 Running and data

- **R-RUN-1** `npm run dev` starts the backend and the frontend together, on Mac, Linux and Windows. It prints the address to open: `http://localhost:5173`.
- **R-RUN-2** The app needs no internet connection once it is installed, fonts included.
- **R-RUN-3** When the database file doesn't exist or is empty, the backend creates the tables and loads the sample data before serving requests.
- **R-RUN-4** `npm run seed` deletes all data and loads fresh sample data. It works whether or not the app is running. After a browser refresh the app shows the sample data.
- **R-RUN-5** `npm test` runs the Vitest, pytest and Playwright tests and exits with a non-zero code if any of them fails. The tests use their own database and ports, so they never touch the user's data and can run while the app is running.
- **R-DATA-1** Every change is written to SQLite before the API responds, so it survives a refresh and a restart.

### 1.2 Records

| Record | Fields | Rules |
|---|---|---|
| Organization | name, website, industry, notes | Name is required. Website is a URL, with `https://` added if it's missing. Industry is chosen from a list (see 2.2) or left blank. |
| Contact | first name, last name, email, phone, job title, organization, status | First and last name are required. Email must be valid if given. Organization is optional. Status is lead, qualified or customer, and defaults to lead. |
| Deal | name, organization, main contact, stage, value, probability, close date | Name, organization (only when adding), stage, value (a whole number ≥ 0) and close date are required. Probability is a whole number from 0 to 100. The main contact is optional and must belong to the deal's organization when it is set. |
| Activity | type, contact, deal, description, occurred at, follow-up date, done | The type is note, call or email. At least one of contact and deal is required. The description is required. Occurred at defaults to now. The follow-up date is optional. Done defaults to false and only matters when there is a follow-up date. |

- **R-REC-1** Every record keeps the time it was created and the time it was last updated.
- **R-REC-2** Stage probabilities: New 5, Qualified 20, Proposal 45, Negotiation 70, Won 100, Lost 0. A deal added at a stage starts with that stage's probability.
- **R-REC-3** When a deal's stage changes, by drag or by edit:
  - its probability becomes the new stage's probability. In the edit form, choosing a stage fills in that stage's probability, and the user can change it before saving.
  - a `stage_change` activity, "Moved from Proposal to Negotiation", is added to the deal, dated now.
  - its furthest stage reached is updated (concern 4).
  - when it moves to Won or Lost, its close date becomes today.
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

- **R-TBL-1** A search box filters rows as the user types, matching any text column without regard to case.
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
- **R-PAGE-2** The contact page shows the contact's details, a link to their organization, their deals as main contact, and their timeline.
- **R-PAGE-3** The deal page shows the deal's details (stage, value, probability, expected revenue, close date, and the late tag if it's late), links to its organization and main contact, a stage control that changes the stage in one click (the four open stages, then "Mark won" and "Mark lost"), and its timeline.
- **R-PAGE-4** The timeline lists the record's activities newest first, by occurred at. Each entry shows an icon for its type, the description, the date and time, and the other record it is linked to, as a link. A follow-up shows its date, its overdue or upcoming state, and a "Mark done" checkbox. Notes, calls and emails have Edit and Delete actions.
- **R-PAGE-5** A "Log activity" form on contact and deal pages has a type, a description, occurred at, an optional follow-up date, and an optional link to the other kind of record. On a contact page that link is one of the contact's deals or any deal. On a deal page it is the main contact by default, or any contact.

### 1.6 Pipeline

- **R-PIPE-1** There is one column per stage, in stage order. The four open stages share the width. Won and Lost are stacked in one narrower column on the right and show their cards compactly, so the whole board fits on a 1440 px screen without scrolling sideways.
- **R-PIPE-2** A card shows the deal's name, organization, value, probability and close date, with the late tag if it's late. Clicking it opens the deal page.
- **R-PIPE-3** Dragging a card to another column changes its stage (R-REC-3). Dragging it within a column or into another column puts it exactly where it was dropped. The order is saved, so it is the same after a refresh. Drag and drop also works with the keyboard.
- **R-PIPE-4** The board's header shows the count, total value and expected revenue of open deals. Each column header shows its count, total value and expected revenue. All of them update as soon as a card is dropped, before the server responds. If the server refuses the move, the card goes back and an error message appears.
- **R-PIPE-5** Each column has a "+" button that opens the add-deal form with that stage set. The new deal goes at the top of its column.

### 1.7 Dashboard

- **R-DASH-1** KPI tiles:
  - Open pipeline: the value and count of open deals.
  - Expected revenue.
  - Won this month: revenue and count, with the change from last month.
  - Win rate over the last 6 months: won ÷ (won + lost), by close date.
- **R-DASH-2** A line chart of revenue won per month over the last 6 months including this one, by close date. The line carries on, dashed, from this month through the next 3 months as expected revenue: value × probability of the open deals whose close date falls in each month. For this month, that's the open deals closing from today to the end of the month, added to the revenue already won, so the dashed line starts where this month is expected to finish. When nothing is left to close this month, the two lines meet. A "Today" marker separates the two. Late deals aren't on the line, because their close date has passed. They count in the Open pipeline tile.
- **R-DASH-3** A bar chart of deals won and lost per month over the same 6 months: won above a centre line, lost below it, with the won count on each bar.
- **R-DASH-4** The pipeline visual: a vertical funnel of value reaching each open stage and Won (concern 4). Beside each stage are its value, its percentage of New and its number of deals. The value at each stage today is on the Pipeline page.
- **R-DASH-5** Follow-ups: activities with a follow-up date that aren't done, in two groups. "Overdue" lists those due before today, oldest first. "Next 7 days" lists those due from today through today + 7. Each one shows the description, the linked contact or deal, its due date and a "Mark done" checkbox. Checking it removes it from the list straight away.
- **R-DASH-6** Recent activity: the 10 most recently occurred activities of every type, system entries included, each linked to its record.
- **R-DASH-7** Every dashboard figure is worked out by the backend from the current data, and the dashboard fetches it again whenever it is opened.

### 1.8 General

- **R-GEN-1** Light mode only, designed for 1280 px wide and up. It stays usable down to 1024 px.
- **R-GEN-2** No errors or warnings in the browser console during normal use.
- **R-GEN-3** Forms validate as the user fills them in and show errors under the field they belong to. Saving shows a short confirmation toast, "Deal saved".
- **R-GEN-4** Money is always shown with its currency, as `$48,500`. Large figures in tiles may be shortened, as `$1.2M`, with the full amount shown on hover.
- **R-GEN-5** Dates are shown as `18 Dec 2026`. Relative dates such as "in 3 days" or "2 days overdue" are used for follow-ups.
- **R-GEN-6** Interactive elements can be reached and used with the keyboard. Dialogs trap focus, and color is never the only signal.

---

## 2. Design

### 2.1 Architecture

```
accountable/
├── package.json          npm scripts, workspaces: ["frontend"], devDeps: concurrently, @playwright/test
├── pyproject.toml        backend deps (uv); installs backend/app as the package `app`
├── uv.lock
├── backend/
│   ├── app/
│   │   ├── main.py       FastAPI app, includes each area's router, startup (create + seed if new)
│   │   ├── core/         db.py (engine, settings), tables.py (all tables, one MetaData), clock.py
│   │   ├── organizations/  router.py, schemas.py, service.py
│   │   ├── contacts/       router.py, schemas.py, service.py
│   │   ├── deals/          router.py, schemas.py, service.py, stages.py (stage rules, positions)
│   │   ├── activities/     router.py, schemas.py, service.py
│   │   ├── dashboard/      router.py, service.py
│   │   └── seed.py       sample data generator, also run by `npm run seed`
│   └── tests/            pytest
├── frontend/
│   ├── package.json
│   ├── vite.config.ts    proxy /api → backend
│   └── src/
│       ├── app/          App, routes, icon rail, query client
│       ├── api/          client.ts: the typed fetch wrapper only
│       ├── components/   shared UI used by two or more features (Button, Panel, Tag, Dialog, DataTable, …)
│       ├── features/     organizations, contacts, deals, activities, pipeline, dashboard:
│       │                 each with its own api.ts (types + TanStack Query hooks), pages, forms, schema.ts
│       ├── lib/          money/date formatting, stage metadata
│       └── styles/       tokens.css, global.css
├── e2e/                  Playwright Test specs + playwright.config.ts
└── data/                 accountable.db (git-ignored)
```

**Code layout.** Code is grouped by business area, not by kind of code, so a future area such as invoices is a new folder and existing areas barely change.

- **Backend:** each area has a `router.py` (HTTP only), `schemas.py` (Pydantic) and `service.py` (plain functions that take a connection and return data). An area's delete rules live in its own service. `core/` holds what every area shares. There's no repository layer, no base CRUD class and no dependency-injection framework: SQLAlchemy Core already separates the code from the database.
- **Frontend:** each feature owns its API hooks and types. `components/` holds only UI that two or more features use.

**Libraries**, chosen because they are popular and well supported:

| Concern | Library |
|---|---|
| Routing | React Router |
| Server state, caching, optimistic updates | TanStack Query |
| Tables (sort, filter) | TanStack Table |
| Charts | Recharts |
| Drag and drop | dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`) |
| Forms and validation | React Hook Form + Zod |
| Accessible dialogs, menus, popovers | Radix UI primitives |
| Dates | date-fns |
| Icons | Lucide |
| Fonts (offline) | `@fontsource/instrument-sans`, `@fontsource/instrument-serif`, `@fontsource/jetbrains-mono` |
| Backend | FastAPI, Uvicorn, SQLAlchemy Core, Pydantic |
| Dev runner | concurrently |

**Ports and config.** The backend runs on 8000 and the frontend on 5173, and Vite proxies `/api` to the backend. The database path comes from `ACCOUNTABLE_DB`, which defaults to `data/accountable.db`. The tests set `ACCOUNTABLE_DB` to a temporary file and use ports 8001 and 5174.

**Scripts** in the root `package.json`:

- `dev`: `concurrently "uv run uvicorn app.main:app --reload --reload-dir backend --port 8000" "npm run dev -w frontend"`
- `seed`: `uv run python -m app.seed`

`app` is importable from anywhere because uv installs `backend/app` as the project's own package (`uv_build` with `module-root = "backend"`), so uvicorn, pytest and `python -m` need no path settings.
- `test`: `node scripts/test-all.mjs`, which runs `test:frontend` (`npm run test -w frontend`), `test:backend` (`uv run pytest`) and `test:e2e` (`playwright test`) in turn. It runs every suite even when an earlier one fails, prints a pass or fail summary, and exits non-zero if any suite failed (R-RUN-5). Playwright's `webServer` starts both servers with the test database.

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
               furthest_stage, position REAL, created_at, updated_at
activities     id PK, type CHECK IN (note, call, email, stage_change, status_change),
               contact_id FK → contacts, deal_id FK → deals,
               description, occurred_at DATETIME, follow_up_date DATE NULL,
               done BOOLEAN, from_stage NULL, to_stage NULL, created_at, updated_at
               CHECK (contact_id IS NOT NULL OR deal_id IS NOT NULL)
```

- SQLite foreign keys are switched on for every connection (`PRAGMA foreign_keys = ON`).
- An activity's links aren't cascaded by the database. The delete handlers apply R-DEL-3 and R-DEL-4 in one transaction: they delete the activities that would be left with no link, then set the remaining links to null.
- The order of cards in a column comes from `position`. A drop sets the position to the midpoint of its new neighbours, and the column is renumbered when the gap gets too small. A new deal gets a position below the column's lowest, so it goes at the top.
- `furthest_stage` keeps the furthest open stage the deal has reached, and `won` once it is won.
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
| `POST /deals/{id}/move` | `{stage, before_id?, after_id?}`: change stage and position in one go, and return the updated deal and any side effects |
| `POST /activities`, `PATCH /activities/{id}`, `DELETE /activities/{id}` | notes, calls and emails only. System types are refused with a 409 |
| `GET /dashboard` | KPIs, monthly series, funnel, stage totals, follow-ups and recent activity, in one response |
| `GET /meta` | stages with their probabilities and colors, and the industries list |

Validation errors return a 422 with errors by field, which the forms show under each field. The rules in each area's `service.py`, and the stage rules in `deals/stages.py`, are plain functions that take a connection, so pytest can test them directly.

### 2.4 Visual design

**Direction.** The look is calm and confident, like a well-kept ledger. Plenty of white space, crisp type, and numbers that line up. Color is saved for meaning (stages, status, alerts) instead of decoration, so the dashboard's colors stand out when they appear.

**Tokens** (`styles/tokens.css`):

| Token | Value | Use |
|---|---|---|
| `--bg` | `#F0F4F5` | page background |
| `--panel` | `#FFFFFF` | panels, cards, tables |
| `--ink` | `#073B4C` | text |
| `--ink-muted` | Midnight at 65% | secondary text, column headings |
| `--line` | Sea Mist `#CDD8DB` at 60% | table row dividers only, never panel outlines |
| `--sea-green` | `#06D6A0` | primary buttons, Won, success |
| `--sea-green-ink` | `#047A5C` | Sea Green text on light backgrounds |
| `--marigold` | `#FFC145` | Proposal, secondary accents |
| `--marigold-ink` | `#8A5D00` | Marigold text on light backgrounds |
| `--coral` | `#F78C6B` | Negotiation, third series |
| `--cerulean` | `#118AB2` | Qualified, information, links |
| `--raspberry` | `#EF476F` | Lost, late, overdue, delete |
| `--sea-mist` | `#CDD8DB` | New, neutral tags |
| `--band` | `#073B4C` | the Pipeline summary band and the current section in the rail, with white and Sea Mist ink |
| `--radius` | 14px panels, 10px cards, 8px inputs and buttons | |
| `--shadow` | `0 1px 2px rgb(7 59 76 / 6%), 0 4px 16px rgb(7 59 76 / 6%)` | panels: lift without an outline |

Text tokens are checked for WCAG AA contrast (4.5:1) during the build and adjusted if they fall short. Text on a fill follows the brand: Midnight on Sea Green, Marigold, Coral and Sea Mist, white on Cerulean and Raspberry. White on brand Cerulean (about 4.0:1) and Raspberry (about 4.1:1) falls short, so where white text sits on them the fill is a darker shade: `#0E7A9E` for Cerulean and `#D13259` for Raspberry. Muted text is `#4D737F`, and links use `#0E7A9E`. `frontend/src/styles/contrast.test.ts` checks every pair at 4.5:1 or more. (Bold 14px text doesn't count as large text under WCAG, so keeping the brand fills with bold text wasn't enough.)

**Type.**

- Instrument Sans for everything by default: 14px body, 13px table text, 600 weight for headings. Page titles are 28px and panel titles 16px.
- JetBrains Mono, with tabular figures, for money, percentages, counts, dates in tables, and KPI figures (32px).
- Instrument Serif, in italic, only as an accent: the dashboard greeting line ("Friday, 18 December") and the empty-state messages.

**Layout.**

- A white icon rail, 76px wide, runs down the left of every screen. At the top is the Accountable mark (a Sea Green rounded square with a Midnight tick), then the five sections, each a 20px Lucide icon over an 11px label. The current section has a Midnight rounded square behind it, with white icon and label.
- The content area has a 28 to 32px gutter and a page header with the title on the left and the main action (a Sea Green "Add deal" button) on the right.
- There are no borders on one edge of panels and no rule lines across the top of the page. The brand forbids both.

**Components.**

- **Buttons:**
  - primary: Sea Green fill, Midnight text.
  - secondary: white with Midnight text and a Sea Mist fill on hover.
  - destructive: Raspberry fill, white text.
  - ghost: icon buttons in table rows.
- **Tags:** pill shapes for stages and statuses, in the colors above.
  - Lead is Sea Mist, Qualified is Cerulean and Customer is Sea Green.
  - Late and Overdue tags are Raspberry with an alert icon.
- **Data table:** a white panel with a toolbar (a search box with an icon, the filter chips, and the Add button on the right). The header row is sticky, with 13px muted headings in sentence case. Rows are 46px high with a hover tint, and number columns are right-aligned in JetBrains Mono. Edit and Delete icons show on row hover.
- **Side panel form:** slides in from the right, 440px wide, with a sticky footer holding Cancel and Save.
- **Delete dialog:** centred and modal. The title is "Delete {name}?", and the body explains what happens to linked records in plain language.
- **Timeline:** a vertical list with a type icon in a soft round badge. Notes are Sea Mist, calls Cerulean, emails Marigold, stage changes take the new stage's color, and status changes are Sea Green. Each date is right-aligned in mono.
- **Empty states:** a serif italic line and an action, such as "No activities yet. Log the first call."

**Pipeline board.**

- A Midnight summary band, 14px radius, sits across the top: the page title in white on the left, then open deals, late deals (in a light Raspberry), total value and expected revenue in mono, and the "Add deal" button on the right. It's the one dark surface in light mode, used here so that the totals read first.
- Each column is a white panel. Its header is filled with the stage color and shows the name, a count pill, the total value and the expected revenue in mono. Header text follows the brand: Midnight on Sea Mist, Marigold, Coral and Sea Green, white on Cerulean and Raspberry.
- Cards sit inside the column on the page background color (`--bg`), with a 10px radius: name and value on the first line, organization below, probability and close date at the bottom. A dragged card turns white, tilts slightly and lifts with a larger shadow.
- A late card turns white with a Raspberry outline, a "Late" tag and a Raspberry close date.
- The four open columns share the width. Won and Lost are stacked in one 210px column, with compact one-line cards and "9 more" below the first few. Below 1280px the board scrolls sideways.

**Dashboard.**

- Three columns: the icon rail, the main area, and a white "Today" panel, 380px wide, on the right.
- The main area starts with the serif greeting line, the "Dashboard" title and the "Add deal" button. Below them is one white panel split into 4 KPI figures (mono, 26px), each with a muted label and a short note, such as "+24% vs November" in Sea Green ink.
- Next comes the full-width line chart (R-DASH-2). Revenue won is a solid Sea Green line with white dots. Expected revenue continues as a dashed Marigold line, starting at this month's expected finish, over a faint Marigold band for the coming months. A dashed Midnight "Today" line marks the current month, and three figures are labelled: this month's revenue won, this month's expected finish (when it's higher than the revenue won), and next month's expected revenue. This month's tooltip shows the revenue won and, when there is any, the revenue still expected.
- Last is a 2-column row: Deals won and lost (R-DASH-3) on the left, and the vertical funnel (R-DASH-4) on the right. The funnel narrows from New at the top to Won, one 50px band per stage in its stage color with the stage name inside. Each band's width at the top is the value that reached that stage, and the figures sit in a column to the right.
- The Today panel has the date and "Today" title, then the Overdue follow-ups (tinted Raspberry, with a Raspberry count), the Next 7 days follow-ups (tinted with the page background), and Recent activity with round type icons.
- Charts have tooltips with exact `$` figures, light horizontal grid lines only, and legends only where there is more than one series.

### 2.5 Mockups

The static mockups in `docs/mockups/` show the dashboard and the pipeline as chosen, with consistent sample figures and today as 18 Dec 2026. Open the HTML files in a browser, or look at the screenshot beside each one.

| Screen | File | Shows |
|---|---|---|
| Dashboard | `dashboard.html`, `dashboard.png` | KPI figures, revenue won with expected revenue ahead, won and lost bars, the vertical funnel, and the Today panel with follow-ups and recent activity |
| Pipeline | `pipeline.html`, `pipeline.png` | Midnight summary band, columns with stage-colored headers, late cards, a card mid-drag, Won and Lost stacked |

The other screens have no mockup. They follow the layout, tokens and components above, with the icon rail. The mockups load fonts and icons from the internet for convenience. The app bundles them. Where a mockup and this text disagree, the text wins.

### 2.6 Sample data (`backend/app/seed.py`)

The seed is deterministic, with `random.Random(42)`, and every date is set relative to the day it runs.

- **15 organizations** across at least 7 industries, with plausible names, websites and notes.
- **40 contacts:** about 16 leads, 10 qualified and 14 customers. 3 of them have no organization (freelancers or early leads).
- **30 deals:**
  - about 12 Won and 5 Lost, with close dates spread over the past 6 months so that every month has some won revenue.
  - about 13 open, spread over New to Negotiation, with close dates over the next 3 months.
  - 3 of the open deals are late. Values range from $2,000 to $120,000.
  - Every won deal's main contact is a customer.
  - Each deal's stage changes up to its current stage are recorded as `stage_change` activities on believable dates, and `furthest_stage` matches them.
- **60 activities** (notes, calls and emails) linked to contacts, deals or both:
  - about 15 have a follow-up date.
  - 4 to 5 of those are overdue, 5 to 6 are due in the next 7 days, a few are later, and a few are done.
- The stage-change and status-change entries come on top of the 60.

### 2.7 Testing

- **pytest:** stage rules (probability reset, the manual probability kept, close date on Won or Lost, customer promotion and its timeline entry, furthest stage), delete rules for each record type, late detection, expected revenue, the dashboard figures against a small fixture, the seed's counts and invariants, and API validation.
- **Vitest:** money and date formatting, stage metadata, the optimistic pipeline total updates, table search and sort helpers, and form schemas.
- **Playwright** (installed Chrome, `channel: "chrome"`): one spec per success criterion in the intent.
  - the dashboard loads with data.
  - add, search, sort, edit and delete in each table, with a refresh in between.
  - the contact status filter.
  - dragging a card between columns and within a column, then a refresh.
  - logging an activity with a follow-up, then seeing it in both timelines and on the dashboard, then marking it done.
  - winning a deal, which sets the close date and the customer status.
  - a check that the console has no errors on every page.
- **Manual pass** (success criterion 8): before calling the MVP done, walk through every section and action in a real browser, using the Playwright MCP, and check each screen by eye against this spec and the mockups. Record the result in `docs/STATUS.md`.
