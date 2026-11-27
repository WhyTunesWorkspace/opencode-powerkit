---
description: Implement a change end to end, verify it, and report the diff
---
Ship this: $ARGUMENTS

1. Restate the definition of done in one line.
2. Find the relevant code with grep; read only the files you will touch.
3. Implement the smallest correct change in the existing style.
4. Verify with the project's own commands (test, typecheck, lint, build).
5. If verification fails, delegate the failure to the `fixer` subagent.

Report: files changed, the command you ran, its real output, and anything you deliberately left out.
