# Improve the harness

Run this at Deploy, after the review fixes and before the merge.

1. Look at what went wrong on this change: the review's findings, what the person corrected and what the checks caught. List them in this change's entry in `docs/STATUS.md`, including the ones left unfixed, so that the next round can spot a repeat.
2. Compare them with the earlier reviews and entries in `docs/STATUS.md`. For a mistake that has happened twice, add the correction to AGENTS.md or docs/REVIEW.md, or suggest a change to docs/STANDARDS.md for the person to make. If a tool can catch it, add it to the checks instead.
3. Remove anything out of date.
4. Improve this file, so that the next round makes a better change. Keep this as the last step.
