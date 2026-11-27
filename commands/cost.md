---
description: Show real token spend, per-model burn, and days of balance left
---

Report spend for today, from whatever your provider exposes (usage page, `/portal/usage`, billing API, or a local script you keep in `bin/`).

Cover:

1. balance and burn for the last 24h
2. which model burns the most, in charged tokens, not request count
3. average input tokens per request against a 40k benchmark
4. the single change that would cut spend fastest

If no usage endpoint is reachable, say so in one line and give the two cheapest
habit changes instead of guessing numbers.
