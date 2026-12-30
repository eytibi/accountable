# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today, and it's the authority on what the product does.

- `docs/spec.md`: the product, its requirements and its design
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding standards; follow them whenever you write or change code
- `docs/STATUS.md`: how to run the app, and what's done so far
- `docs/REVIEW.md`: how changes are reviewed
- `docs/changes/<branch name>/`: one folder per change, with its `intent.md` (why) and `plan.md` (how)

Only read the current change's folder, the one named after the current git branch. The other folders are history: don't read them.

Update `docs/STATUS.md` when you finish a piece of work

## Tests

Run `npm test` from the repo root before calling work done. It runs every suite, even when an earlier one fails, and exits non-zero if any fails:

- `npm run test:frontend`: TypeScript check and Vitest unit tests (`frontend/src/**/*.test.ts(x)`)
- `npm run test:backend`: pytest (`backend/tests/`)
- `npm run test:e2e`: Playwright (`e2e/`), with its own servers on ports 8001 and 5174 and its own database, `data/e2e.db`

Fix failures until `npm test` passes.
