---
description: Run the npm test suite and fix failures until green
subagent: true
---

Run `npm test`. For each failure: identify the root cause from the output, apply the smallest correct fix, and re-run. Stop after 5 attempts or if the failure needs a design decision. Report: what broke, what you changed, the final test output.

$ARGUMENTS