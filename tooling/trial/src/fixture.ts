import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { runCli } from "./cli.ts"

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
writeFileSync("seen.json", JSON.stringify({ pid: process.pid, args: process.argv.slice(2), env: Object.keys(env).sort(), home: env.HOME, homeMode: (statSync(env.HOME + "/..").mode & 0o777).toString(8), inHome: walk(env.HOME).sort(), config: env.CLAUDE_CONFIG_DIR, login: existsSync(login) ? { link: lstatSync(login).isSymbolicLink(), mode: (lstatSync(login).mode & 0o777).toString(8), text: readFileSync(login, "utf8") } : null }))
if (env.FAKE_REFRESH !== undefined) writeFileSync(login, env.FAKE_REFRESH)
if (env.FAKE_CRASH === "1") rmSync("../transcript.jsonl")
print({ type: "system", subtype: "init", model: "fake-model", tools: ["Bash"] })
const counter = env.FAKE_COUNTER
const before = counter !== undefined && existsSync(counter) ? Number(readFileSync(counter, "utf8")) : 0
if (counter !== undefined) writeFileSync(counter, String(before + 1))
if (env.FAKE_SLEEP_MS !== undefined) await new Promise((done) => setTimeout(done, Number(env.FAKE_SLEEP_MS)))
const ok = (turns, extra = {}) => print({ type: "result", subtype: "success", is_error: false, num_turns: turns, total_cost_usd: turns / 100, usage: { input_tokens: 100 * turns, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0, output_tokens: 10 * turns }, ...extra })
if (env.FAKE_VOID !== undefined && before < Number(env.FAKE_VOID_TIMES ?? "1000")) {
  if (env.FAKE_VOID === "crash") process.exit(1)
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

export const project = (shape: TaskShape): string => {
  const dir = mkdtempSync(path.join(tmpdir(), "trial-"))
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
    { cwd, now: () => (tick += 1000) },
  )
  return { code, out: out.join("\n"), err: err.join("\n") }
}
