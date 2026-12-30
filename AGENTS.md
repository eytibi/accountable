# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

Read `docs/spec.md` first. It describes the whole product as it stands today, and it's the authority on what the product does.

- `docs/spec.md`: the product, its requirements and its design
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding standards; follow them whenever you write or change code
- `docs/STATUS.md`: how to run the app, and what's done so far
- `docs/REVIEW.md`: how changes are reviewed
- `docs/IMPROVE.md`: how to improve this harness; follow it at Deploy, after the review fixes and before the merge
- `docs/changes/<branch name>/`: one folder per change, with its `intent.md` (why) and `plan.md` (how)

Only read the current change's folder, the one named after the current git branch. The other folders are history: don't read them.

Update `docs/STATUS.md` when you finish a piece of work

## Checks and tests

Run `npm run check` from the repo root before calling work done. It runs every check, even when an earlier one fails, and exits non-zero if any fails:

- Prettier and ESLint on `frontend/`, and ruff format and ruff check on `backend/`, with a maximum cyclomatic complexity of 15 per function
- tsc on `frontend/`, and ty on `backend/`
- gitleaks on the git history and the files, allowing only the git-ignored `.env`
- `npm test`, which runs every suite:
  - `npm run test:frontend`: TypeScript check and Vitest unit tests (`frontend/src/**/*.test.ts(x)`), with at least 80% coverage
  - `npm run test:backend`: pytest (`backend/tests/`), with at least 80% coverage
  - `npm run test:e2e`: Playwright (`e2e/`), with its own servers on ports 8001 and 5174 and its own database, `data/e2e.db`

While you work, `npm run check:quick` runs the same checks without the end-to-end tests, and `npm run format` fixes the formatting.

When code relies on something that can fail or be refused, such as browser storage, a request or odd input, handle the failure and add a test for it.

Fix failures until `npm run check` passes. Fix the code: don't weaken a rule, lower a threshold, or skip or suppress a check. If a rule doesn't suit this project, ask first.

Three hooks back this up. Don't bypass them (for example with `git commit --no-verify`):

- Git pre-commit (`lefthook.yml`): formats the staged files, then runs lint, types and gitleaks, without the tests
- Claude Code, end of turn (`.claude/hooks/check-on-stop.mjs`): runs `npm run check:quick` and sends failures back once
- Claude Code, before an edit (`.claude/hooks/protect-env.mjs`): blocks edits to `.env`; ask the user to make them
