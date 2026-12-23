# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/intent.md`: what we're building
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

## Tests

Run `npm test` from the repo root before calling work done. It runs every suite, even when an earlier one fails, and exits non-zero if any fails:

- `npm run test:frontend`: TypeScript check and Vitest unit tests (`frontend/src/**/*.test.ts(x)`)
- `npm run test:backend`: pytest (`backend/tests/`)
- `npm run test:e2e`: Playwright (`e2e/`), with its own servers on ports 8001 and 5174 and its own database, `data/e2e.db`

Fix failures until `npm test` passes.
