#!/usr/bin/env node
/*
 * opencode-powerkit installer
 *
 *   node install.js                      # auto-detect targets
 *   node install.js --target opencode    # only OpenCode
 *   node install.js --target dsh         # only DeepSeek Harness
 *   node install.js --cheap-model provider/model --no-autocommit
 *   node install.js --dry-run            # show what would change
 *
 * Safe by default: existing agents/commands are never overwritten unless
 * --force is passed, and every modified config file is backed up first.
 */
const fs = require("node:fs")
const path = require("node:path")
const os = require("node:os")

const ROOT = __dirname
const args = process.argv.slice(2)

function flag(name) {
  return args.includes("--" + name)
}
function value(name, fallback) {
  const i = args.indexOf("--" + name)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : fallback
}

const DRY = flag("dry-run")
const FORCE = flag("force")
const CHEAP_MODEL = value("cheap-model", "")
const AUTO_COMMIT = !flag("no-autocommit")
const TARGET = value("target", "auto")

const HOME = os.homedir()
const OPENCODE_DIR = value("opencode-dir", path.join(HOME, ".config", "opencode"))
const DSH_DIR = value("dsh-dir", process.env.DSH_HOME || path.join(HOME, ".dsh"))

const log = (...a) => console.log(...a)
const plan = []
function act(label, fn) {
  if (DRY) {
    plan.push(label)
    log("  would " + label)
    return
  }
  fn()
  log("  " + label)
}

function backup(file) {
  if (!fs.existsSync(file)) return
  const dir = path.join(path.dirname(file), ".powerkit-backup")
  fs.mkdirSync(dir, { recursive: true })
  const name = path.basename(file) + "." + new Date().toISOString().replace(/[:.]/g, "-")
  fs.copyFileSync(file, path.join(dir, name))
}

function copyFile(srcRel, destDir, options = {}) {
  const src = path.join(ROOT, srcRel)
  const dest = path.join(destDir, path.basename(srcRel))
  if (!fs.existsSync(src)) return
  if (fs.existsSync(dest) && !FORCE && !options.overwrite) return
  act("write " + path.relative(HOME, dest), () => {
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    if (fs.existsSync(dest) && options.backup !== false) backup(dest)
    fs.copyFileSync(src, dest)
  })
}

function readJson(file) {
  const raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")
  return JSON.parse(raw)
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8")
}

// ---------------------------------------------------------------- OpenCode

function installOpencode() {
  log("\nOpenCode -> " + OPENCODE_DIR)
  fs.mkdirSync(OPENCODE_DIR, { recursive: true })

  for (const f of fs.readdirSync(path.join(ROOT, "agents"))) {
    copyFile(path.join("agents", f), path.join(OPENCODE_DIR, "agents"))
  }
  for (const f of fs.readdirSync(path.join(ROOT, "commands"))) {
    copyFile(path.join("commands", f), path.join(OPENCODE_DIR, "commands"))
  }
  copyFile(path.join("plugins", "package.json"), path.join(OPENCODE_DIR, "plugins"), { overwrite: true })
  copyFile(path.join("plugins", "src", "index.ts"), path.join(OPENCODE_DIR, "plugins", "src"), { overwrite: true })
  copyFile(path.join("config", "dcp.jsonc"), OPENCODE_DIR)

  if (fs.existsSync(path.join(OPENCODE_DIR, "AGENTS.md")) && !FORCE) {
    log("  AGENTS.md exists, kept (use --force to replace)")
  } else {
    copyFile("AGENTS.md", OPENCODE_DIR)
  }

  const autopilot = { cheapModel: CHEAP_MODEL || "", autoCommit: AUTO_COMMIT, autoFormat: true, trimSearchAgents: true }
  act("write autopilot.json", () => {
    const file = path.join(OPENCODE_DIR, "autopilot.json")
    backup(file)
    writeJson(file, autopilot)
  })

  const cfgFile = path.join(OPENCODE_DIR, "opencode.json")
  act("merge opencode.json", () => {
    let cfg
    if (fs.existsSync(cfgFile)) {
      backup(cfgFile)
      cfg = readJson(cfgFile)
    } else {
      cfg = readJson(path.join(ROOT, "config", "opencode.example.json"))
    }
    cfg.plugins = Array.isArray(cfg.plugins) ? cfg.plugins : []
    const hasLocal = cfg.plugins.some((p) => (typeof p === "string" ? p : p && p.package) === "./plugins")
    if (!hasLocal) cfg.plugins.push("./plugins")
    if (!cfg.default_agent) cfg.default_agent = "omni"
    writeJson(cfgFile, cfg)
  })

  if (!CHEAP_MODEL) {
    log("\n  note: no --cheap-model given. Set it later in ~/.config/opencode/autopilot.json,")
    log('        e.g. { "cheapModel": "provider/cheap-model-id" }. Without it the router is off.')
  }
}

// -------------------------------------------------------------------- DSH

function stripFrontmatter(raw) {
  const lines = raw.split(/\r?\n/)
  if (lines[0].trim() !== "---") return raw
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === "---") return lines.slice(i + 1).join("\n")
  }
  return raw
}

function presetYaml(agentFile) {
  const raw = fs.readFileSync(path.join(ROOT, "agents", agentFile), "utf8").replace(/^\uFEFF/, "")
  const body = stripFrontmatter(raw).trim()
  const text = body
    .split(/\r?\n/)
    .map((l) => "      " + l)
    .join("\n")
  return [
    "# Generated by opencode-powerkit. Review before use; DSH preset format is alpha.",
    "- id: persona",
    "  name: '@deepseek-ai/dsh-persona'",
    "  config:",
    "    text: |",
    text,
    "- insert:",
    "    - id: tools",
    "      name: '@deepseek-ai/dsh-tools'",
    "",
  ].join("\n")
}

function mergeAgentsMd(file) {
  const ours = fs.readFileSync(path.join(ROOT, "AGENTS.md"), "utf8")
  const START = "<!-- powerkit:start -->"
  const END = "<!-- powerkit:end -->"
  const block = START + "\n" + ours.trim() + "\n" + END + "\n"
  if (!fs.existsSync(file)) {
    act("write " + path.relative(HOME, file), () => {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, ours)
    })
    return
  }
  const current = fs.readFileSync(file, "utf8")
  if (current.includes(START)) {
    const next = current.replace(new RegExp(START + "[\\s\\S]*?" + END), block.trimEnd())
    act("update powerkit block in " + path.relative(HOME, file), () => {
      backup(file)
      fs.writeFileSync(file, next)
    })
    return
  }
  act("append powerkit block to " + path.relative(HOME, file), () => {
    backup(file)
    fs.writeFileSync(file, current.replace(/\s*$/, "\n\n") + block)
  })
}

function installDsh() {
  log("\nDeepSeek Harness -> " + DSH_DIR)
  fs.mkdirSync(DSH_DIR, { recursive: true })

  mergeAgentsMd(path.join(DSH_DIR, "AGENTS.md"))

  for (const f of fs.readdirSync(path.join(ROOT, "agents"))) {
    const id = f.replace(/\.md$/, "")
    const dir = path.join(DSH_DIR, ".agent-presets", id)
    const file = path.join(dir, "agent.cordis.yml")
    if (fs.existsSync(file) && !FORCE) {
      log("  preset " + id + " exists, kept")
      continue
    }
    act("write preset " + id, () => {
      fs.mkdirSync(dir, { recursive: true })
      if (fs.existsSync(file)) backup(file)
      fs.writeFileSync(file, presetYaml(f))
    })
  }

  log("\n  next: set your default model in " + path.join(DSH_DIR, "settings.yaml"))
  log("        agent-default-model: { provider: <provider>, model: <cheap-model> }")
  log("  then: dsh web   (pick a preset for hard work, omni for everything else)")
}

// -------------------------------------------------------------------- main

const hasOpencode = fs.existsSync(OPENCODE_DIR)
const hasDsh = fs.existsSync(DSH_DIR)
let targets = []
if (TARGET === "auto") {
  if (hasOpencode) targets.push("opencode")
  if (hasDsh) targets.push("dsh")
  if (!targets.length) targets = ["opencode"]
} else if (TARGET === "both") targets = ["opencode", "dsh"]
else targets = [TARGET]

log("opencode-powerkit" + (DRY ? "  (dry run)" : ""))
if (targets.includes("opencode")) installOpencode()
if (targets.includes("dsh")) installDsh()

log("\ndone." + (DRY ? " nothing was written." : ""))
log("restart opencode (or run `dsh web` again) to pick up the new agents.")
if (DRY && plan.length) log("\n" + plan.length + " change(s) planned.")
