# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle and two contrast fixes: the count pills on Qualified and Lost, and the link color.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Decisions

- The toggle sits at the bottom of the icon rail, apart from the five sections: a moon or sun icon over a short label, in the same style as the sections.
- Dark mode uses the brand's surfaces as written: a `#04232E` page with pure black (`#000000`) panels. Pipeline cards use the page color, so they stand out from their black columns.
- The Pipeline summary band, the current section's square in the rail and the confirmation toasts use a lighter shade of Midnight in dark mode, with white text, so they stand out from the page.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
