# Plan: dark mode

How we build what `intent.md` asks for and `docs/spec.md` describes (R-GEN-8, R-GEN-9, section 2.4 and concern 14). No new dependencies, and no backend, API or database changes.

**The approach.** `<html data-theme="dark">` turns dark mode on. `tokens.css` holds the light values in `:root` and the dark ones in a single `[data-theme="dark"]` block. Everything else uses the tokens, so it follows the mode without knowing about it.

**Two light mode fixes.** Light mode has two places below the spec's 4.5:1 contrast, and this change fixes both. Nothing else in light mode changes, apart from the toggle.

| Place | Token | Today | New | Contrast |
|---|---|---|---|---|
| Count pills on the Qualified and Lost column headers | `--count-on-dark` | white at 22% | black at 15%, in both modes | 3.3:1 and 3.5:1, now 6.3:1 |
| Links, which fall short on the page background | `--cerulean-ink` | `#0E7A9E` | `#0D7698` | 4.4:1, now 4.7:1 |

## 1. Files that change

### New

| File | What it does |
|---|---|
| `frontend/src/app/colorMode.ts` | `useColorMode()`: reads the current mode from `<html>`, and on a switch sets `data-theme` and saves the choice in local storage |
| `frontend/src/app/ColorModeToggle.tsx` | The button at the foot of the rail: icon, short label and accessible name |
| `frontend/src/app/ColorModeToggle.test.tsx` | Unit tests for the toggle |
| `frontend/src/styles/colors.test.ts` | Fails if a color is written anywhere in the frontend outside `tokens.css` |
| `e2e/dark-mode.spec.ts` | End-to-end tests for the mode |
| `docs/changes/dark-mode/*.png` | `dashboard-light`, `dashboard-dark`, `pipeline-light` and `pipeline-dark` |

### Changed

| File | Change |
|---|---|
| `frontend/index.html` | A short inline script in the head sets `data-theme` from local storage before anything is drawn. The global stylesheet is linked here, so it loads before the first paint in development too |
| `frontend/src/main.tsx` | No longer imports `global.css` |
| `frontend/src/styles/tokens.css` | The new tokens, the dark block, and `color-scheme` for the browser's own controls. The unused `--line-solid` goes |
| `frontend/src/styles/global.css` | Tokens replace the hardcoded hover and overlay colors. Text on bright fills uses `--on-fill`. The current section, selected chips and toasts use `--band`. Outlines use `--control-line`. Styles for the toggle |
| `frontend/src/styles/contrast.test.ts` | Checks each pair in each mode |
| `frontend/src/lib/stages.ts` and its test | Stage colors become token references, such as `var(--sea-green)` |
| `frontend/src/app/IconRail.tsx` | The rail holds the sections' navigation and, below it, the toggle |
| `frontend/src/features/pipeline/pipeline.css`, `Column.tsx` | Hover, count pill, late outline and dragged card use tokens. `Column.tsx` compares the text color with a hex value today, so that check changes too |
| `frontend/src/features/dashboard/RevenueChart.tsx`, `WonLostChart.tsx`, `DashboardPage.tsx`, `dashboard.css` | Lines, dots, bars, axes, labels, legends and tooltips use tokens |
| `frontend/src/features/activities/ActivityIcon.tsx`, `LogActivityForm.tsx`, `activities.test.tsx` | Icon badges and the radio buttons use tokens |
| `frontend/src/features/deals/DealPage.tsx` | "Mark won" sets its text color with `--on-fill`. It inherits the ink today, which turns light in dark mode |
| `frontend/src/test-setup.ts` | Clears the saved mode after each test |
| `docs/spec.md` | Already describes this change. Only values corrected during phases 2 and 4 |
| `docs/STATUS.md` | What was done |

## 2. Order of work

Each phase ends with `npm run check:quick` passing, and phases 1, 3 and 4 with `npm run check`.

### Phase 1: move every color into tokens, then fix the two contrast problems

1. Take "before" screenshots of light mode with a throwaway script: every section, a record page of each kind, a side panel, a delete dialog, a toast, a chart tooltip and the main hover states. The script and its images aren't committed.
2. Add the new tokens with today's light values, `--count-on-dark` included, and replace every hardcoded color.
3. Point stage colors, icon badges, charts and legends at the tokens.
4. Add `colors.test.ts`, and update the tests that expect hex values.
5. Take the screenshots again, on the same day and with fresh sample data, and compare them pixel by pixel. They must be identical, which proves that moving the colors changed nothing.
6. Add the count pills and the links on the page background to `contrast.test.ts`, and see both fail. Then set the two new values. Only the count pills on Qualified and Lost and the links may look different.
7. Take the "before" screenshots again, for the comparison in phase 4.

### Phase 2: the dark values

1. Extend `contrast.test.ts` to run in each mode, with the extra pairs dark mode needs. It fails until the dark values exist.
2. Add the dark block and `color-scheme` to `tokens.css`.
3. Set `data-theme` by hand in the browser and look at every screen. Correct any value that looks wrong, in both `tokens.css` and the spec.

### Phase 3: the toggle, and remembering the choice

1. Write the toggle's unit tests, then `colorMode.ts` and `ColorModeToggle.tsx`.
2. Put the toggle at the foot of the rail.
3. Add the inline script and the stylesheet link to `index.html`, so a page opens in the right mode.
4. Write `e2e/dark-mode.spec.ts`.

### Phase 4: check by eye and finish

1. Use both modes in a real browser at 1440, 1280 and 1024 px, against the spec: every section, record page, form with errors, dialog, toast, tooltip, date picker and drag.
2. Compare light mode with the screenshots from the end of phase 1, again on one day's sample data: if the day has changed, retake them from the phase 1 code first. Only the toggle may differ.
3. Save the four screenshots at 1440 × 900.
4. Correct `docs/spec.md` if any value changed, update `docs/STATUS.md`, and run `npm run check`.

## 3. Risks

| Risk | What we do about it |
|---|---|
| **Light mode changes by accident.** Many styles use one token for two jobs, such as `--ink` for both text and fills. | Phase 1 moves the colors first, and the screenshots must match pixel for pixel before the two fixes or any dark value go in. |
| **Midnight text on bright fills turns light.** Primary buttons, tags, the logo and "Mark won" all take their text color from `--ink`. | They move to `--on-fill`, and the contrast test checks that token on every fill in both modes. |
| **The page flashes white when it opens in dark mode.** In development, Vite adds the styles with JavaScript, after the first paint. | The inline script and the linked stylesheet both come before the app. An end-to-end test holds the app back and checks that the page is already dark. |
| **Recharts brings its own colors.** The dot under the pointer has a white ring by default, which `colors.test.ts` can't see. | Set that ring to the panel color, and check every tooltip and hover state by eye. |
| **Black on black.** Dialogs, tooltips and dragged cards lose their edges, because shadows don't show. | `--raised` and `--scrim`, as in the spec, checked by eye in phase 4. |
| **The lighter Midnight looks weak.** It is only 2.2:1 against the dark page. | Judge it in phase 2, while it's one value to change. White and Sea Mist text on it must stay at 4.5:1. |
| **The storage key is in two places.** The inline script can't import from the app. | A comment in each points to the other, and the reload test fails if they differ. |
| **Test helpers may not resolve `var(...)`.** jsdom has no real rendering. | Unit tests check which token is used, and the end-to-end tests check the resulting colors. |

## 4. Proof

### Unit tests (Vitest)

`ColorModeToggle.test.tsx`:

- With nothing saved, the app is in light mode and the button is called "Switch to dark mode".
- Clicking it turns dark mode on, saves the choice, and changes the label to "Light" and the name to "Switch to light mode".
- Clicking again goes back to light mode and saves that.
- When the page opens in dark mode, the toggle starts in dark mode.
- The toggle is on every section and on the "Page not found" page.

`contrast.test.ts`, in each mode:

- Every existing pair is at least 4.5:1.
- `--on-fill` on Sea Green, Marigold, Coral and Sea Mist.
- Ink and muted ink on `--raised`, `--hover` and `--raspberry-tint`, and ink on both control hover colors.
- White, Sea Mist and `--band-late` on `--band`.
- White on `--raspberry-fill-hover`.
- Each stage's text on its fill.
- Links on the page background.
- Each column header's text on its count pill, with the pill's see-through color blended over the header.

`colors.test.ts`:

- No hex, `rgb()` or `hsl()` color in the frontend's styles and components outside `tokens.css`.

Updated: `stages.test.ts` and `activities.test.tsx` expect each stage's token.

### End-to-end tests (Playwright)

`dark-mode.spec.ts`. Like every spec, it fails on any console error or warning:

- **Toggle and reload (success criterion 2):** the app opens in light mode, the toggle turns the page and panels dark, and they are still dark after a reload. Switching back to light is remembered too.
- **Device setting:** with the device set to dark and nothing saved, the app opens in light mode.
- **Every section:** dark mode stays on through all five sections, a record page and an unknown address, and the toggle is on each one.
- **No flash:** with the app's script held back, the page background is already dark.
- **Charts, dialogs and messages:** in dark mode the revenue chart's labels, a side panel, a delete dialog and a confirmation toast have their dark colors.
- **Keyboard:** the toggle can be reached with Tab and works with Enter and Space.

The existing end-to-end specs keep passing in light mode.

### Success criteria

| Criterion in `intent.md` | Proof |
|---|---|
| 1. `npm run check` passes | Run at the end of phases 1, 3 and 4, and by CI on push |
| 2. A new end-to-end test proves the toggle and the reload | "Toggle and reload" in `e2e/dark-mode.spec.ts` |
| 3. Screenshots in both modes | The four images saved in phase 4 |
| Light mode changes only by the toggle and the two contrast fixes | The pixel comparisons in phases 1 and 4, and `contrast.test.ts` for the fixes |
