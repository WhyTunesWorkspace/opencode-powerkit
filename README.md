# opencode-powerkit

A working setup for a coding agent that finishes things instead of chatting:
8 agents with clear roles, 11 slash commands, a small autopilot plugin, and a
token budget that survives a long day.

Works with **OpenCode** as is. Works with **DeepSeek Harness (dsh)** through
generated agent presets plus the same operating rules.

No personas, no telemetry, no API keys, no network calls. Plain files you can
read in five minutes and delete in one.

## Install: OpenCode

```bash
git clone https://github.com/WhyTunesWorkspace/opencode-powerkit
cd opencode-powerkit
node install.js --target opencode --cheap-model "provider/model-id"
```

Windows: `install.ps1` instead of `node install.js`.

Restart OpenCode. The default agent becomes `omni`.

What you get:

- `omni` plans, delegates, and keeps going until the task is done
- `deep` for architecture, migrations, hard bugs
- `explore`, `researcher`, `fixer`, `auditor`, `critic`, `oracle` as subagents
- 11 commands: `/ship` `/audit` `/harden` `/research` `/cost` `/spending`
  `/test` `/review` `/standup` `/debug` `/explain`
- autopilot: cheap model for titles/summaries/compaction, format on write,
  one commit per completed turn, trimmed tools for search agents

Existing files are never overwritten without `--force`; everything touched is
backed up to `.powerkit-backup/`. `--dry-run` shows the plan first.

## If you use Inferhold

Inferhold speaks the OpenAI-compatible API, so there is nothing to hand-wire.
Two commands give a complete, tiered setup:

```bash
export INFERHOLD_API_KEY="sk-..."        # PowerShell: $env:INFERHOLD_API_KEY="sk-..."
node install.js --target opencode --provider inferhold
node install.js --target dsh --provider inferhold --api-key "$INFERHOLD_API_KEY"
```

That writes the provider block (`https://api.inferhold.com/v1`), makes
`inferhold/deepseek-v4.1-flash-1017` the default, and assigns tiers:

| role | model |
|---|---|
| omni, titles, summaries, compaction | `deepseek-v4.1-flash-1017` |
| deep, fixer, auditor, researcher | `deepseek-v4-pro` |
| critic, oracle | `gpt-6.2-sol` |
| explore | `minimax-m3.1-flash` |

Your key never enters git: it goes to `~/.config/opencode/opencode.json` or
`~/.dsh/.env` on your machine only. Prefer hand-editing? Copy
`config/opencode.inferhold.example.json` over your `opencode.json`.

## Install: DeepSeek Harness

```bash
npx @deepseek-ai/dsh          # Node 22.19+ or 24+
node install.js --target dsh
```

The installer writes the rules into `~/.dsh/AGENTS.md` (appending a marked block
if you already have one) and generates one preset per agent under
`~/.dsh/.agent-presets/<id>/agent.cordis.yml`. Then pick a preset in `dsh web`.

Point DSH at your model in `~/.dsh/settings.yaml`, key in `~/.dsh/.env`. Full
walkthrough: [docs/DSH.md](docs/DSH.md).

dsh has no plugin API yet, so autopilot does not apply there. You still get the
agent prompts, the roles, the rules and the token discipline.

## What is in here

```
agents/        omni deep oracle critic fixer auditor researcher
commands/      11 slash commands (OpenCode)
plugins/       autopilot: router, format, commit, tool trim
config/        opencode.example.json, dcp.jsonc
docs/          OPENCODE.md  DSH.md  TOKEN_ECONOMY.md  MODEL_ROUTING.md
install.js     installer for both harnesses (dry-run, backups, idempotent)
AGENTS.md      the global operating rules
```

## Why it is cheap to run

- One task per session. The whole transcript is re-sent every step, so a stale
  chat is the real bill.
- Search subagents get read-only tools and a short prompt.
- Titles, summaries and compaction go to the cheapest capable model.
- Context pruning at about half the model window.
- Strong models only where they change the outcome.

Details and numbers: [docs/TOKEN_ECONOMY.md](docs/TOKEN_ECONOMY.md).

## Safety

- Agents never print secrets and treat `.env`, keys and credential files as
  read-only.
- The autopilot commit skips `.env*`, `*.pem`, `*.key`, credential files and
  build output.
- Destructive actions (mass delete, force push, publish, production) are
  confirmed first. This is a rule in `AGENTS.md`, not a sandbox.
- The installer only writes inside the config directories you point it at, backs
  up whatever it replaces, and never touches your provider credentials.

MIT licensed. Fork it, strip it, make it yours.
