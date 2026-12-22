The project has not yet started.

## Done

- 2026-12-18: Clarified `docs/intent.md` through an interview: what deleting does to linked records, each stage's usual probability of close, close date when a deal is Won or Lost, contact promoted to customer when a deal is Won, activities linked to a contact, a deal or both, optional organization on contacts, the 7-day window for upcoming follow-ups, and the amount of sample data.
- 2026-12-18: Wrote `docs/spec.md`: concerns, numbered requirements, and the design. The design covers architecture, libraries, data model, API, brand-based visual design, sample data and testing.
- 2026-12-18: Made three design directions for the dashboard and pipeline in `docs/mockups/` (1 Cockpit, 2 Forecast, 3 Flow), each as self-contained HTML with a Playwright screenshot beside it.
- 2026-12-18: Chose the dashboard (the Forecast direction, with a vertical funnel) and the pipeline (the Cockpit direction), both with the icon rail. They are `docs/mockups/dashboard.html` and `docs/mockups/pipeline.html`, with screenshots. The other directions are deleted. `docs/spec.md` sections 1.7, 2.4 and 2.5 now describe this design.
- 2026-12-22: Wrote `docs/plan.md`: the files that change, the order of work in 9 phases (0 to 8) with the spec IDs each delivers, the risks, the proof (pytest, Vitest and Playwright tests mapped to the spec and the intent's success criteria), and a traceability table covering all 46 spec IDs. No code yet.
- 2026-12-22: Changed the code layout in `docs/spec.md` 2.1 and `docs/plan.md` 1.1 to 1.3 to group code by business area: backend `app/core/` plus one folder per area (router, schemas, service), and frontend features that own their API hooks. `app` is installed as a package by uv, so no path settings are needed.
