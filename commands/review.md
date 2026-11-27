---
description: Review the current git diff for bugs, missing tests, and risky changes
subagent: true
---

Review the staged and unstaged changes:

!`git diff --stat && git diff`

Report in order: correctness bugs, missing or weak tests, risky or irreversible changes, style drift. Cite `file:line`. Do not edit anything.

$ARGUMENTS
