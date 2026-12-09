import { spawn } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach } from "vitest"
import { runCli } from "./cli.ts"
import type { Tally } from "./tally.ts"

if (!(process.env["HOME"] ?? "").startsWith(path.join(tmpdir(), "trial-test-home-"))) {
  throw new Error(
    "trial's tests need a fake home folder, and this run has the real one. Import ./test-home.ts first in the test file.",
  )
}

const fakeAgent = `#!/usr/bin/env node
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { spawn } from "node:child_process"
const env = process.env
const print = (line) => console.log(JSON.stringify(line))
const login = env.CLAUDE_CONFIG_DIR + "/.credentials.json"
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((each) => each.isDirectory() ? walk(dir + "/" + each.name) : [(dir + "/" + each.name).slice(env.HOME.length + 1)])
writeFileSync("seen.json", JSON.stringify({ pid: process.pid, args: process.argv.slice(2), env: Object.keys(env).sort(), home: env.HOME, vars: { connectors: env.ENABLE_CLAUDEAI_MCP_SERVERS, addedRules: env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD, commit: env.TRIAL_COMMIT }, homeMode: (statSync(env.HOME + "/..").mode & 0o777).toString(8), inHome: walk(env.HOME).sort(), config: env.CLAUDE_CONFIG_DIR, login: existsSync(login) ? { link: lstatSync(login).isSymbolicLink(), mode: (lstatSync(login).mode & 0o777).toString(8), text: readFileSync(login, "utf8") } : null }))
if (env.FAKE_REFRESH !== undefined) writeFileSync(login, env.FAKE_REFRESH)
if (env.FAKE_CRASH === "1" && env.TRIAL_PROBE !== "1") rmSync("../transcript.jsonl")
print({ type: "system", subtype: "init", model: "fake-model", tools: ["Bash"] })
if (env.TRIAL_PROBE === "1") {
  if (env.FAKE_PROBE === "usage-limit") { print({ type: "result", subtype: "success", is_error: true, num_turns: 1, api_error_status: 429, api_error_type: "rate_limit_error", api_error: "usage_limit_reached", terminal_reason: "api_error", result: "You've hit your weekly limit · resets Dec 10, 9pm (UTC)" }); process.exit(1) }
  if (env.FAKE_PROBE === "login") { print({ type: "result", subtype: "success", is_error: true, num_turns: 1, result: "Not logged in · Please run /login" }); process.exit(1) }
  print({ type: "result", subtype: "success", is_error: false, num_turns: 1, result: "ok", usage: { input_tokens: 1, output_tokens: 1 } })
  process.exit(0)
}
const counter = env.FAKE_COUNTER
const before = counter !== undefined && existsSync(counter) ? Number(readFileSync(counter, "utf8")) : 0
if (counter !== undefined) writeFileSync(counter, String(before + 1))
if (env.FAKE_SLEEP_MS !== undefined) await new Promise((done) => setTimeout(done, Number(env.FAKE_SLEEP_MS)))
const ok = (turns, extra = {}) => print({ type: "result", subtype: "success", is_error: false, num_turns: turns, total_cost_usd: turns / 100, usage: { input_tokens: 100 * turns, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0, output_tokens: 10 * turns }, ...extra })
if (env.FAKE_VOID !== undefined && before < Number(env.FAKE_VOID_TIMES ?? "1000")) {
  if (env.FAKE_VOID === "crash") process.exit(1)
  if (env.FAKE_VOID === "usage-limit") { print({ type: "result", subtype: "success", is_error: true, num_turns: 1, api_error_status: 429, api_error_type: "rate_limit_error", api_error: "usage_limit_reached", terminal_reason: "api_error", result: "You've hit your weekly limit · resets Dec 10, 9pm (UTC)" }); process.exit(1) }
  if (env.FAKE_VOID === "old-limit") { ok(1, { result: "Claude AI usage limit reached|1765000000", total_cost_usd: 0 }); process.exit(0) }
  const status = { "rate-limit": 429, overloaded: 529, login: 401 }[env.FAKE_VOID]
  print({ type: "result", subtype: "success", is_error: true, num_turns: 1, api_error_status: status, terminal_reason: "api_error", result: "API Error: Request rejected (" + status + ")", usage: { input_tokens: 0, output_tokens: 0 } })
  process.exit(1)
}
const turns = Number(env.FAKE_TURNS ?? "4") + (Number(env.TRIAL_INDEX) % 3)
for (let turn = 1; turn <= turns; turn++) {
  const id = "toolu_" + turn
  print({ type: "assistant", message: { id: "msg_" + turn, content: [{ type: "tool_use", id, name: turn % 2 ? "Bash" : "Edit", input: {} }] } })
  print({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, is_error: turn === 1 && env.FAKE_TOOL_ERROR === "1", content: "ok" }] } })
}
if (env.FAKE_CUT !== undefined) {
  print({ type: "result", subtype: env.FAKE_CUT, is_error: true, num_turns: turns, total_cost_usd: 0.5, usage: { input_tokens: 1, output_tokens: 1 } })
  process.exit(1)
}
if (env.FAKE_FAIL !== "1") writeFileSync("done.txt", "done")
if (env.FAKE_CHILD === "pipe") spawn("sh", ["-c", "echo $$ > child.pid; exec sleep 600"], { stdio: ["ignore", "ignore", "inherit"] }).unref()
if (env.FAKE_CHILD === "vanish") {
  spawn("setsid", ["env", "-i", "sh", "-c", "echo $$ > child.pid.tmp && mv child.pid.tmp child.pid; exec sleep 600"], { stdio: "ignore", detached: true }).unref()
  while (!existsSync("child.pid")) await new Promise((done) => setTimeout(done, 20))
}
if (env.FAKE_CHILD === "escape") spawn("sh", ["-c", "echo $$ > child.pid; exec sleep 600"], { stdio: "ignore", detached: true }).unref()
ok(turns)
if (env.FAKE_EXIT !== undefined) process.exit(Number(env.FAKE_EXIT))
`

export type TaskShape = {
  readonly arms: Readonly<Record<string, { readonly setup?: string; readonly env?: Readonly<Record<string, string>> }>>
  readonly judge?: string
  readonly teardown?: string
  readonly setup?: string
  readonly minutes?: number
  readonly primary?: string
  readonly checks?: readonly { readonly name: string; readonly run: string }[]
  readonly stepMinutes?: number
  readonly agent?: Readonly<Record<string, unknown>>
}

const made: string[] = []

export const scratchDir = (prefix: string): string => {
  const dir = mkdtempSync(path.join(tmpdir(), prefix))
  made.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true })
})

export const project = (shape: TaskShape): string => {
  const dir = scratchDir("trial-")
  mkdirSync(path.join(dir, "fixture"))
  writeFileSync(path.join(dir, "fixture", "start.txt"), "start\n")
  const agent = path.join(dir, "fake-agent.mjs")
  writeFileSync(agent, fakeAgent)
  chmodSync(agent, 0o755)
  const task = {
    name: "fake",
    prompt: "Write done.txt.",
    setup: shape.setup ?? 'cp -r "$TRIAL_TASK_DIR/fixture/." .',
    checks: shape.checks ?? [
      { name: "started", run: "test -f start.txt" },
      { name: "done", run: "test -f done.txt" },
    ],
    ...(shape.judge === undefined ? {} : { judge: shape.judge }),
    ...(shape.teardown === undefined ? {} : { teardown: shape.teardown }),
    ...(shape.primary === undefined ? {} : { primary: shape.primary }),
    ...(shape.stepMinutes === undefined ? {} : { stepMinutes: shape.stepMinutes }),
    agent: {
      bin: agent,
      model: "fake",
      minutes: shape.minutes ?? 1,
      tools: ["Read", "Edit", "Bash(node --test)"],
      ...shape.agent,
    },
    arms: shape.arms,
  }
  writeFileSync(path.join(dir, "task.json"), JSON.stringify(task, null, 2))
  return dir
}

export type Run = { readonly code: number; readonly out: string; readonly err: string }

export const run = async (cwd: string, ...args: string[]): Promise<Run> => {
  const out: string[] = []
  const err: string[] = []
  let tick = 0
  const code = await runCli(
    args,
    { out: (line) => out.push(line), err: (line) => err.push(line) },
    { cwd, now: () => (tick += 1000), wiped: [] },
  )
  return { code, out: out.join("\n"), err: err.join("\n") }
}

export const tallyOf = (out: string): Tally & { stopped: unknown } => {
  const parsed = JSON.parse(out) as { tally: Tally; stopped: unknown }
  return { ...parsed.tally, stopped: parsed.stopped }
}

export const differs = (result: Tally) => result.tests.filter((each) => each.differs).map((each) => each.metric)

export const trial = (dir: string, ...args: string[]) =>
  run(dir, ...args, "--out", path.join(dir, "out"), "--retry-wait", "0")

export const record = (dir: string, slot: string, attempt = 1) =>
  JSON.parse(readFileSync(path.join(dir, "out", "runs", slot, String(attempt), "record.json"), "utf8")) as {
    outcome: Record<string, unknown>
    seconds: number
    leftRunning?: number
  }

export const seen = (dir: string, slot: string) =>
  JSON.parse(readFileSync(path.join(dir, "out", "runs", slot, "1", "workspace", "seen.json"), "utf8")) as {
    pid: number
    homeMode: string
    args: string[]
    env: string[]
    home: string
    vars: { connectors?: string; addedRules?: string; commit?: string }
    inHome: string[]
    config: string
    login: { link: boolean; mode: string; text: string } | null
  }

export const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  try {
    return !/^[ZX]$/.test(
      readFileSync(`/proc/${pid}/stat`, "utf8")
        .replace(/^.*\) /s, "")
        .split(" ")[0] ?? "",
    )
  } catch {
    return false
  }
}

export const login = (text: string) => {
  const config = scratchDir("trial-login-")
  writeFileSync(path.join(config, ".credentials.json"), text, { mode: 0o600 })
  const scratch = scratchDir("trial-tmp-")
  process.env["CLAUDE_CONFIG_DIR"] = config
  process.env["TMPDIR"] = scratch
  return { file: path.join(config, ".credentials.json"), scratch }
}

export const logins = (...dirs: string[]) =>
  dirs.flatMap((dir) =>
    (readdirSync(dir, { recursive: true }) as string[])
      .filter((each) => path.basename(each) === ".credentials.json")
      .map((each) => path.join(dir, each)),
  )

export const real = JSON.stringify({
  claudeAiOauth: {
    accessToken: "a1",
    refreshToken: "r1",
    expiresAt: 1,
    scopes: ["user:inference"],
    subscriptionType: "max",
  },
})

export const refreshedLogin = JSON.stringify({
  claudeAiOauth: {
    accessToken: "a2",
    refreshToken: "r2",
    expiresAt: 2,
    scopes: ["user:inference"],
    subscriptionType: "max",
  },
})

export const bin = (dir: string, args: string[]) => {
  const child = spawn(process.execPath, [path.join(import.meta.dirname, "test-main.ts"), ...args], {
    cwd: dir,
    env: process.env,
    stdio: ["ignore", "pipe", "pipe"],
  })
  let err = ""
  child.stderr.on("data", (chunk: Buffer) => (err += chunk.toString()))
  const exited = new Promise<{ code: number | null; signal: string | null; err: string }>((done) =>
    child.on("close", (code, signal) => done({ code, signal, err })),
  )
  return { child, exited }
}

export const until = async (check: () => boolean, ms = 20_000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out waiting")
    await new Promise((done) => setTimeout(done, 50))
  }
}

export const keepEnvironment = (): void => {
  const saved = { ...process.env }
  afterEach(() => {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]
    Object.assign(process.env, saved)
  })
}
