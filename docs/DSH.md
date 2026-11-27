# DeepSeek Harness (dsh) setup

DSH is a different harness from OpenCode: its own config tree, its own agent
format, and no plugin API yet. The prompts, the operating rules and the token
discipline carry over; the autopilot plugin does not.

Tested against DSH 0.1.5-alpha (npm 0.1.2-rc.1). Presets are alpha, so treat the
generated files as a starting point, not as gospel.

## 1. Install

```bash
npx @deepseek-ai/dsh          # needs Node 22.19+ or 24+
dsh web                       # http://127.0.0.1:3080
```

Everything below lives in `~/.dsh` (or `$DSH_HOME` if you set it).

## 2. Point DSH at your model

`~/.dsh/settings.yaml`:

```yaml
agent-default-model:
  provider: myprovider
  model: cheap-model-id

permission:
  defaultPreset: ask

llm-pi-ai:
  providers:
    myprovider:
      apiKeyEnv: MY_API_KEY
      api: openai-completions
      baseURL: https://api.example.com/v1
      models:
        - id: cheap-model-id
        - id: strong-model-id
```

Put the key itself in `~/.dsh/.env` as `MY_API_KEY=...` or in
`~/.dsh/.credentials.yaml` (chmod 600). Never in `settings.yaml`, never in a
preset, never in git.

DSH talks to any OpenAI-compatible endpoint: given a base URL ending in `/v1`
and a bearer key, it works here.

## 3. Run the installer

```bash
node install.js --target dsh
```

It does two things:

- `~/.dsh/AGENTS.md` - writes the global operating rules. If you already have
  one, it appends a powerkit block (delimited by `powerkit:start` and
  `powerkit:end` HTML comments) instead of clobbering your file, and updates
  that block on re-runs. Backups go to `~/.dsh/.powerkit-backup/`.
- `~/.dsh/.agent-presets/<id>/agent.cordis.yml` - one preset per agent: `omni`,
  `deep`, `oracle`, `critic`, `fixer`, `auditor`, `explore`, `researcher`.

Presets are never overwritten unless you pass `--force`.

## 4. Use it

```bash
dsh web
dsh --profile headless "refactor the auth module"
```

Suggested habit, same as OpenCode:

| job | preset |
|---|---|
| everyday work | `omni` |
| architecture, migrations, security | `deep` |
| design review before implementing | `critic` or `oracle` |
| "where is this code" | `explore` |

## What maps and what does not

| OpenCode | dsh |
|---|---|
| `agents/*.md` | `.agent-presets/*/agent.cordis.yml` |
| frontmatter `model:` | `settings.yaml` `agent-default-model`, per-preset `config.model` |
| `AGENTS.md` | `$DSH_HOME/AGENTS.md` plus project chain |
| `commands/*.md` slash commands | no equivalent; paste the prompt or save it as a preset |
| `plugins/` autopilot | no plugin API: no auto-commit, no auto-format, no router |
| `dcp.jsonc` pruning | built-in context management; see `dsh --dump-config` |
| `opencode.json` | `settings.yaml` + `profiles/<name>/cordis.patch.yml` |

Without the plugin you keep the agent prompts, the delegation roles, the
operating rules and the token discipline. You lose automatic commits, formatting
on write, and title/summary routing. DSH still compacts context on its own -
watch which model does it, because summarizing with a weak model is the
expensive mistake.

## Preset format, if you want to edit it

`~/.dsh/.agent-presets/<id>/agent.cordis.yml`:

```yaml
- id: persona
  name: '@deepseek-ai/dsh-persona'
  config:
    text: |
      You are ...
      (the whole agent prompt, indented)
- insert:
    - id: tools
      name: '@deepseek-ai/dsh-tools'
```

Write into your profile (`~/.dsh/profiles/<name>/cordis.patch.yml`) rather than
the base `cordis.yml`; the base is regenerated. Patches match entries by `id`,
and a patched entry replaces the whole `config` block - so copy the persona
config fully when you override it.

## Verify

```bash
dsh --dump-config        # merged config
cat ~/.dsh/AGENTS.md     # rules in place
ls ~/.dsh/.agent-presets # presets in place
```
## Inferhold on dsh

`node install.js --target dsh --provider inferhold` writes `~/.dsh/settings.yaml`
with the provider, the default model and the model list. If you already have a
`settings.yaml`, it writes `settings.inferhold.snippet.yaml` next to it instead -
merge those top-level keys by hand.

Expected shape:

```yaml
agent-default-model:
  provider: inferhold
  model: deepseek-v4.1-flash-1017
llm-pi-ai:
  providers:
    inferhold:
      apiKeyEnv: INFERHOLD_API_KEY
      api: openai-completions
      baseURL: https://api.inferhold.com/v1
      models:
        - id: deepseek-v4.1-flash-1017
        - id: deepseek-v4-pro
```

Key: put `INFERHOLD_API_KEY=sk-...` in `~/.dsh/.env` (the installer does it when
you pass `--api-key`). Then `dsh web` and pick `omni` for normal work.
