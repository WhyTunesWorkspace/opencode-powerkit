# Token economy

The bill is not driven by the price per token. It is driven by how many times
you re-send the same context. One long session at 100k input tokens per step
costs more than ten short sessions at 20k.

## The five that matter

1. One task, one session. Start fresh when the topic changes. The whole
   transcript goes out on every step, so a long chat multiplies everything:
   stale file dumps, abandoned branches, old questions.
2. Read slices, not files. Search first, then read with offset and limit.
   A 900-line file read out of caution costs about 25k tokens and is forgotten
   two steps later.
3. Cap tool output at the source. Ask the command for what you need: porcelain
   status, the first 50 lines, one field, a byte count. Trimming after the fact
   still paid for the tokens.
4. Prune before it hurts. DCP (dcp.jsonc) compresses old turns once the context
   crosses a threshold. Set the threshold near half your model window. Without
   it, every step pays for the whole history.
5. Route by difficulty. Titles, summaries, compaction and search run on a cheap
   model; only hard work goes to the strong one. Keep one model per task:
   switching re-sends everything without cache benefit.

## Cheap wins people skip

- Batch independent tool calls in one round; each round has overhead.
- Do not re-read a file you just edited to verify it; the tool already reported.
- Do not paste a whole error log; the first and last 20 lines carry the signal.
- Ask for a plan before a big change; a wrong 30-step detour is the most
  expensive thing in a session.
- Delegate wide search to explore: its context is discarded afterwards and the
  result comes back as a short answer.
- Compress at chapter boundaries. A summary of 40 turns is cheaper than keeping
  all 40 in context forever.

## What to measure

Input tokens per request, not cost per token.

- A model that is 3x cheaper but reads 2x more context is a loss.
- A flat, high average means long sessions. A spiky profile means a few huge
  reads.
- Output tokens are usually a rounding error unless you generate files.

Track requests and input tokens per model for a day, then compare with your
habits. Most people find the request count and the average context size, not the
model choice, is where the money went.

## Practical defaults

- Global model: cheap and tool-capable.
- title, summary, compaction, explore: cheap.
- deep, fixer, auditor, researcher: strong.
- oracle, critic: a different family from the strong tier, used sparingly.
- Compaction on, pruning at about half the context window.
- Tool output capped around 1500 lines / 48 KB.
