# Model routing

The kit is provider-neutral. Quality comes from routing each job to the right
tier instead of sending everything to the most expensive model.

## Tiers

| tier | jobs | typical choice |
|---|---|---|
| cheap | title, summary, compaction, explore, routine edits, the default agent | smallest model that still calls tools reliably |
| strong | deep, fixer, auditor, researcher, planning, debugging | strongest model you can afford per token |
| max | oracle, critic second opinions | a different family than the strong tier, on purpose |

## Rules that matter

1. A cheap model must support tool calling. Many free or promotional endpoints
   are chat-only; an agent pointed at one looks alive and does nothing. Test with
   a task that requires search plus a file read.
2. Do not route compaction to a weak model. It summarizes your context; a bad
   summary loses the thread and costs more in retries.
3. Use a different family for review. oracle and critic are most useful when
   they do not share blind spots with the model that produced the work.
4. Same task, same tier. Switching models mid-task re-sends the whole transcript
   to a new endpoint with no cache benefit.

## Setting it

Global default in `opencode.json`:

```json
{ "model": "provider/model" }
```

Per agent, in the frontmatter of `agents/<id>.md`:

```yaml
---
description: ...
mode: subagent
model: provider/strong-model
---
```

Or in `opencode.json`, which wins over the file:

```json
{ "agents": { "explore": { "model": "provider/cheap-model", "steps": 60 } } }
```

Autopilot routing for title, summary and compaction lives in `autopilot.json` as
`cheapModel`, so it changes without touching agents.

## Measuring

If your provider has a usage endpoint, compare input tokens per request, not
cost per token. A 3x cheaper model on 2x the context is a loss. The usual cause
of a large average is one long session, not the model.
