import { appendFileSync, existsSync, readFileSync, statSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { dirname, extname, join, resolve } from "node:path"
import { spawnSync } from "node:child_process"

// ---------------------------------------------------------------------------
// autopilot: small quality-of-life layer for OpenCode.
//
// 1. routes title / summary / compaction requests to a cheap model
// 2. formats files after edit/write when the project has a formatter
// 3. trims the tool list for search-only subagents
// 4. commits once per idle turn inside a git repo (opt-in)
//
// Everything is provider-neutral: the cheap model is whatever you put in
// ~/.config/opencode/autopilot.json. No model names are hardcoded.
// ---------------------------------------------------------------------------

const CONFIG_PATHS = [
  join(homedir(), ".config", "opencode", "autopilot.json"),
  join(homedir(), ".config", "opencode", "autopilot.jsonc"),
]

type AutopilotConfig = {
  cheapModel?: string
  autoCommit?: boolean
  autoFormat?: boolean
  trimSearchAgents?: boolean
  searchAgents?: string[]
}

const DEFAULTS: Required<Omit<AutopilotConfig, "cheapModel">> = {
  autoCommit: true,
  autoFormat: true,
  trimSearchAgents: true,
  searchAgents: ["explore", "researcher", "auditor", "critic"],
}

let configCache: { at: number; value: AutopilotConfig } | undefined

function config(): AutopilotConfig {
  const now = Date.now()
  if (configCache && now - configCache.at < 5000) return configCache.value
  for (const p of CONFIG_PATHS) {
    try {
      if (!existsSync(p)) continue
      const raw = readFileSync(p, "utf8").replace(/^\uFEFF/, "").replace(/^\s*\/\/.*$/gm, "")
      const value = JSON.parse(raw) as AutopilotConfig
      configCache = { at: now, value }
      return value
    } catch (e: any) {
      log("CONFIG-ERR " + String(e && e.message))
    }
  }
  configCache = { at: now, value: {} }
  return {}
}

const LOG = join(tmpdir(), "opencode-autopilot.log")
const log = (s: string) => {
  try {
    appendFileSync(LOG, new Date().toISOString() + " " + s + "\n")
  } catch {}
}

const SEARCH_TOOLS = ["read", "glob", "grep", "webfetch", "websearch", "todowrite", "todoread", "skill", "task"]
const LIMIT = 12

function trimTools(tools: any, keep: string[]): number {
  let changed = 0
  for (const k of Object.keys(tools)) {
    const base = k.split(/[.:_]/).pop() as string
    if (!keep.includes(base)) {
      delete tools[k]
      changed++
    }
  }
  return changed
}

const COMMIT_SKIP = /(^|[\\/])(node_modules|\.git|dist|build|out|\.next|coverage|vendor)([\\/]|$)/i

function autoCommit(root: string) {
  try {
    const top = findRoot(root) || root
    if (!top) return
    const gd = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: top, encoding: "utf8", timeout: 15000, windowsHide: true })
    if (gd.status !== 0) return
    const repo = String(gd.stdout || "").trim()
    if (!repo) return
    const st = spawnSync("git", ["status", "--porcelain"], { cwd: repo, encoding: "utf8", timeout: 20000, windowsHide: true })
    if (st.status !== 0) return
    const lines = String(st.stdout || "").replace(/\r/g, "").split("\n").filter((x) => x.length > 0)
    if (!lines.length) return
    const staged: string[] = []
    for (const ln of lines) {
      let p = ln.slice(3).trim()
      if (p.includes(" -> ")) p = p.split(" -> ").pop() as string
      if (p.startsWith("??")) p = p.slice(2).trim()
      p = p.replace(/^"|"$/g, "")
      if (!p || COMMIT_SKIP.test(p)) continue
      staged.push(p)
    }
    if (!staged.length) {
      log("COMMIT none")
      return
    }
    const SECRET = /(^|[\\/])(\.env(\..*)?|\.ssh|\.aws|\.gnupg|id_rsa.*|id_ed25519.*|.*\.pem|.*credentials.*|.*secret.*)([\\/]|$)/i
    const risky = staged.filter((p) => SECRET.test(p))
    if (risky.length) {
      log("COMMIT-SKIP secret " + risky.slice(0, 3).join(","))
      for (const p of risky) staged.splice(staged.indexOf(p), 1)
    }
    if (!staged.length) {
      log("COMMIT none")
      return
    }
    const add = spawnSync("git", ["add", "--"].concat(staged), { cwd: repo, encoding: "utf8", timeout: 30000, windowsHide: true })
    if (add.status !== 0) {
      log("COMMIT-ADD-FAIL " + String(add.stderr || "").slice(0, 120))
      return
    }
    const names = staged.slice(0, 3).map((x) => x.split(/[\\/]/).pop()).join(", ")
    const subject = "autopilot: " + names + (staged.length > 3 ? " (+" + (staged.length - 3) + ")" : "")
    const head = lines.slice(0, 6).map((x) => "  " + x.trim()).join("\n")
    const msg = subject + "\n\n" + head + "\n\n" + staged.length + " file(s)"
    const c = spawnSync("git", ["commit", "-q", "-m", msg], { cwd: repo, encoding: "utf8", timeout: 60000, windowsHide: true })
    if (c.status === 0) log("COMMIT ok " + staged.length + " files in " + top)
    else log("COMMIT-FAIL " + String(c.stderr || c.stdout || "").slice(0, 160))
  } catch (e: any) {
    log("COMMIT-ERR " + String(e && e.message))
  }
}

const SKIP = /(^|[\\/])(node_modules|\.git|dist|build|out|\.next|coverage|vendor)([\\/]|$)/i
const CODE = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".css", ".scss", ".md", ".yaml", ".yml"])

function findRoot(start: string): string | undefined {
  let dir = start
  for (let i = 0; i < 12; i++) {
    if (
      existsSync(join(dir, "package.json")) ||
      existsSync(join(dir, ".prettierrc")) ||
      existsSync(join(dir, ".prettierrc.json")) ||
      existsSync(join(dir, "prettier.config.js")) ||
      existsSync(join(dir, "go.mod")) ||
      existsSync(join(dir, "Cargo.toml")) ||
      existsSync(join(dir, "pyproject.toml")) ||
      existsSync(join(dir, ".git"))
    )
      return dir
    const up = dirname(dir)
    if (up === dir) break
    dir = up
  }
  return undefined
}

function hasPrettier(root: string): boolean {
  if (
    existsSync(join(root, ".prettierrc")) ||
    existsSync(join(root, ".prettierrc.json")) ||
    existsSync(join(root, ".prettierrc.yml")) ||
    existsSync(join(root, "prettier.config.js")) ||
    existsSync(join(root, "prettier.config.mjs"))
  )
    return true
  try {
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
    return !!pkg.prettier
  } catch {
    return false
  }
}

function run(cmd: string, args: string[], cwd: string): void {
  try {
    const r = spawnSync(cmd, args, { cwd, timeout: 20000, windowsHide: true, stdio: "ignore" })
    if (r.status !== 0) log("FMT-FAIL " + cmd + " " + args[0] + " status=" + r.status)
  } catch (e: any) {
    log("FMT-ERR " + String(e && e.message))
  }
}

function autoFormat(file: string): void {
  try {
    if (!existsSync(file) || SKIP.test(file)) return
    if (statSync(file).size > 512000) return
    const ext = extname(file).toLowerCase()
    const root = findRoot(dirname(file))
    if (!root) return
    if (CODE.has(ext) && hasPrettier(root)) {
      const bin = join(root, "node_modules", ".bin", process.platform === "win32" ? "prettier.cmd" : "prettier")
      if (existsSync(bin)) run(bin, ["--write", file], root)
    } else if (ext === ".go") run("gofmt", ["-w", file], root)
    else if (ext === ".rs") run("rustfmt", ["--edition", "2021", file], root)
    else if (ext === ".py") run("ruff", ["format", file], root)
  } catch (e: any) {
    log("FMT-ERR " + String(e && e.message))
  }
}

function parseCheap(spec: string | undefined): { providerID: string; id: string } | undefined {
  if (!spec) return undefined
  const i = spec.indexOf("/")
  if (i <= 0 || i === spec.length - 1) return undefined
  return { providerID: spec.slice(0, i), id: spec.slice(i + 1) }
}

const plugin = {
  id: "autopilot",
  async setup(ctx: any) {
    const cfg = config()
    const cheap = parseCheap(cfg.cheapModel)
    log("SETUP version=" + String(ctx.app.version) + " cheap=" + (cheap ? cheap.providerID + "/" + cheap.id : "off"))

    await ctx.session.hook("context", (e: any) => {
      try {
        if (!e.tools) return
        const trim = cfg.trimSearchAgents ?? DEFAULTS.trimSearchAgents
        if (!trim) return
        const list = cfg.searchAgents ?? DEFAULTS.searchAgents
        if (!list.includes(String(e.agent))) return
        const before = Object.keys(e.tools).length
        if (before <= LIMIT) return
        const removed = trimTools(e.tools, SEARCH_TOOLS)
        if (removed) log("TRIM " + e.agent + " " + before + "->" + (before - removed))
      } catch (err: any) {
        log("TRIM-ERR " + String(err && err.message))
      }
    })

    await ctx.session.hook("experimental.model.resolve", (e: any) => {
      try {
        if (!cheap || !e.model || !e.model.providerID) return
        const k = String(e.kind)
        if (k !== "title" && k !== "generate" && k !== "compaction") return
        if (String(e.model.providerID) === cheap.providerID && String(e.model.id) === cheap.id) return
        log("ROUTE " + k + " " + e.model.providerID + "/" + e.model.id + " -> " + cheap.providerID + "/" + cheap.id)
        e.model.providerID = cheap.providerID
        e.model.id = cheap.id
      } catch (err: any) {
        log("ROUTE-ERR " + String(err && err.message))
      }
    })

    await ctx.tool.hook("execute.after", (e: any) => {
      if (e.status !== "completed") return
      if (e.tool !== "edit" && e.tool !== "write") return
      if (!(cfg.autoFormat ?? DEFAULTS.autoFormat)) return
      const p = e.input && (e.input.filePath || e.input.path || e.input.file)
      if (!p || typeof p !== "string") return
      const abs = p.match(/^[a-zA-Z]:[\\/]|^\//) ? p : resolve((ctx as any).location.directory, p)
      autoFormat(abs)
    })

    // one commit per completed turn, only inside a real git repo
    let lastCommit = 0
    await ctx.event.subscribe({ types: ["session.idle"] as any }, async () => {
      try {
        if (!(cfg.autoCommit ?? DEFAULTS.autoCommit)) return
        const now = Date.now()
        if (now - lastCommit < 3000) return
        lastCommit = now
        autoCommit((ctx as any).location.directory)
      } catch (er: any) {
        log("COMMIT-ERR " + String(er && er.message))
      }
    })
    log("HOOKS context+resolve+format+commit ok")
  },
}
export default plugin