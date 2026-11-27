# OpenCode setup

## Install (2 minutes)

```bash
git clone https://github.com/WhyTunesWorkspace/opencode-powerkit
cd opencode-powerkit
node install.js --target opencode --cheap-model "myprovider/cheap-model-id"
```

On Windows run `install.ps1` instead; it wraps the same script.

`--cheap-model` is the `provider/model` that autopilot sends title, summary and
compaction requests to. Point it at your cheapest decent model. Without it the
router stays off and nothing breaks.

Restart OpenCode. `omni` becomes the default agent.

## What gets written

| target | what |
|---|---|
| `~/.config/opencode/agents/` | omni, deep, oracle, fixer, auditor, critic, researcher |
| `~/.config/opencode/commands/` | 11 slash commands |
| `~/.config/opencode/plugins/` | autopilot plugin (5 hooks, no network, no telemetry) |
| `~/.config/opencode/dcp.jsonc` | context pruning thresholds |
| `~/.config/opencode/AGENTS.md` | global operating rules (only if you have none) |
| `~/.config/opencode/autopilot.json` | router model, autocommit, autoformat |
| `~/.config/opencode/opencode.json` | adds `./plugins` to `plugins`, sets `default_agent` |

Existing agents, commands and config are never overwritten without `--force`.
Every file the installer touches is copied to `.powerkit-backup/` first.
Run `node install.js --dry-run` to see the plan without writing anything.

## Agents

| agent | kind | model tier | use for |
|---|---|---|---|
| `omni` | primary, default | cheap | everything: it delegates on its own |
| `deep` | primary | strong | architecture, migrations, hard bugs, security |
| `oracle` | subagent | strong | second opinion on design |
| `critic` | subagent | strong | break a plan before it ships |
| `explore` | subagent | cheap | fast codebase search |
| `researcher` | subagent | strong | external sources, comparisons |
| `fixer` | subagent | strong | build/test/lint failures end to end |
| `auditor` | subagent | strong | security and correctness review |

Model lines were stripped on purpose: each agent inherits the global model until
you set `model:` in its frontmatter. Recommended split:

- `omni`, `explore` -> cheap model
- `deep`, `fixer`, `auditor`, `researcher`, `oracle`, `critic` -> strong model
- `title`, `summary`, `compaction` -> cheap model (the installer sets this)

## Autopilot config

`~/.config/opencode/autopilot.json`:

```json
{
  "cheapModel": "myprovider/cheap-model-id",
  "autoCommit": true,
  "autoFormat": true,
  "trimSearchAgents": true,
  "searchAgents": ["explore", "researcher", "auditor", "critic"]
}
```

- `cheapModel` empty or missing: router off, everything uses your default model.
- `autoCommit`: one `autopilot: ...` commit per idle turn, inside a git repo.
  Paths under `node_modules`, `dist`, `.env*`, `*.pem`, `*credentials*` are skipped.
  Set to `false` if you commit by hand.
- `autoFormat`: runs prettier / gofmt / rustfmt / ruff when the project has them.
  Never installs anything.
- `trimSearchAgents`: search-only subagents keep 12 read-only tools instead of
  the full tool list, which cuts their prompt size.

Log: `%TEMP%/opencode-autopilot.log` (Windows) or `/tmp/opencode-autopilot.log`.

## Commands

`/ship` `/audit` `/harden` `/research` `/cost` `/spending` `/test` `/review`
`/standup` `/debug` `/explain`

## Context pruning (DCP)

`dcp.jsonc` is read by the `@tarquinen/opencode-dcp` plugin. Defaults here:
prune above 90k tokens down to 45k. On long sessions this is the difference
between one cheap request and one expensive one. Tune it to your model's
context window: keep the upper threshold at ~50% of it.

Remove the plugin from `plugins` if you prefer no pruning.

## Troubleshooting

- Agents missing in the picker: restart OpenCode; check `opencode api get /api/agent`.
- Plugin not loading: the `plugins` array must contain `"./plugins"`, and that
  folder must have `package.json` plus `src/index.ts`.
- Autocommit firing too often: set `"autoCommit": false`.
- Nothing works: `node install.js --target opencode --dry-run --force` shows
  exactly which files would be replaced.