import "./test-home.ts"
import { spawn } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { scopes, useScopes } from "./exec.ts"
import { project, run } from "./fixture.ts"
import type { Tally } from "./tally.ts"

vi.setConfig({ testTimeout: 30_000 })

const tallyOf = (out: string): Tally & { stopped: unknown } => {
  const parsed = JSON.parse(out) as { tally: Tally; stopped: unknown }
  return { ...parsed.tally, stopped: parsed.stopped }
}

const differs = (result: Tally) => result.tests.filter((each) => each.differs).map((each) => each.metric)

const trial = (dir: string, ...args: string[]) => run(dir, ...args, "--out", path.join(dir, "out"), "--retry-wait", "0")

const record = (dir: string, slot: string, attempt = 1) =>
  JSON.parse(readFileSync(path.join(dir, "out", "runs", slot, String(attempt), "record.json"), "utf8")) as {
    outcome: Record<string, unknown>
    seconds: number
    leftRunning?: number
  }

const seen = (dir: string, slot: string) =>
  JSON.parse(readFileSync(path.join(dir, "out", "runs", slot, "1", "workspace", "seen.json"), "utf8")) as {
    pid: number
    homeMode: string
    args: string[]
    env: string[]
    home: string
    inHome: string[]
    config: string
    login: { link: boolean; mode: string; text: string } | null
  }

const alive = (pid: number) => {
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

const saved = { ...process.env }

const login = (text: string) => {
  const config = mkdtempSync(path.join(tmpdir(), "trial-login-"))
  writeFileSync(path.join(config, ".credentials.json"), text, { mode: 0o600 })
  const scratch = mkdtempSync(path.join(tmpdir(), "trial-tmp-"))
  process.env["CLAUDE_CONFIG_DIR"] = config
  process.env["TMPDIR"] = scratch
  return { file: path.join(config, ".credentials.json"), scratch }
}

const logins = (...dirs: string[]) =>
  dirs.flatMap((dir) =>
    (readdirSync(dir, { recursive: true }) as string[])
      .filter((each) => path.basename(each) === ".credentials.json")
      .map((each) => path.join(dir, each)),
  )

const real = JSON.stringify({
  claudeAiOauth: {
    accessToken: "a1",
    refreshToken: "r1",
    expiresAt: 1,
    scopes: ["user:inference"],
    subscriptionType: "max",
  },
})

const refreshedLogin = JSON.stringify({
  claudeAiOauth: {
    accessToken: "a2",
    refreshToken: "r2",
    expiresAt: 2,
    scopes: ["user:inference"],
    subscriptionType: "max",
  },
})

const bin = (dir: string, args: string[]) => {
  const child = spawn(process.execPath, [path.join(import.meta.dirname, "main.ts"), ...args], {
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

const until = async (check: () => boolean, ms = 20_000) => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out waiting")
    await new Promise((done) => setTimeout(done, 50))
  }
}

afterEach(() => {
  for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key]
  Object.assign(process.env, saved)
})

describe("the verdict", () => {
  it("finds no difference between two identical arms", async () => {
    const dir = project({ arms: { a: {}, b: {} }, primary: "turns" })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b")
    expect(done.code).toBe(0)
    expect(done.out).toContain("primary metric: turns (passed runs only)")
    expect(done.out).toMatch(/^passed +5 +5$/m)
    expect(done.out).toMatch(/^ {2}turns \(primary\) +5 \(4-6\) +5 \(4-6\)$/m)
    expect(done.out).toContain("pass rate: a 5/5, b 5/5; 0 points")
    expect(done.out).toContain("verdict: no difference shown in pass rate, turns (lowest adjusted p 1.000)")
    expect(done.out).toContain("not tested, shown to describe the runs only: model requests, tool calls")
    expect(differs(tallyOf((await run(dir, "show", "out", "--json")).out))).toEqual([])
  })

  it("finds a planted difference in the primary metric and only tests that metric", async () => {
    const dir = project({
      arms: { a: { env: { FAKE_TURNS: "4" } }, b: { env: { FAKE_TURNS: "8" } } },
      primary: "turns",
    })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--json")
    expect(done.code).toBe(0)
    const result = tallyOf(done.out)
    expect(result.tests.map((each) => each.metric)).toEqual(["passed", "turns"])
    expect(differs(result)).toEqual(["turns"])
    const turns = result.tests.find((each) => each.metric === "turns")!
    expect(turns.change).toEqual({ estimate: 4, low: 3, high: 5 })
    expect(turns.p).toBeCloseTo(2 / 252, 6)
    expect(turns.adjusted).toBeCloseTo(4 / 252, 6)
    const text = (await run(dir, "show", "out")).out
    expect(text).toContain(
      "turns: median a 5, b 9; shift +4 (95% CI +3 to +5), +80% (+60% to +100%); p 0.008, adjusted 0.016, differs",
    )
    expect(text).toContain("verdict: b differs from a in turns +80% (adjusted p 0.016).")
  })

  it("gives no verdict below five runs per arm, only numbers", async () => {
    const dir = project({
      arms: { a: { env: { FAKE_TURNS: "4" } }, b: { env: { FAKE_TURNS: "8" } } },
      primary: "turns",
    })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "3")
    expect(done.out).toContain("no verdict on pass rate: finished runs a 3, b 3; a test needs 5 per arm.")
    expect(done.out).toContain("no verdict on turns: passed runs a 3, b 3; a test needs 5 per arm.")
    expect(done.out).not.toContain("verdict:")
    expect(done.out).toMatch(/^ {2}turns \(primary\) +5 \(4-6\) +9 \(8-10\)$/m)
  })

  it("corrects for every metric when no primary is declared", async () => {
    const dir = project({ arms: { a: { env: { FAKE_TURNS: "4" } }, b: { env: { FAKE_TURNS: "8" } } } })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--json")
    const result = tallyOf(done.out)
    expect(result.primary).toBeNull()
    expect(result.tests.map((each) => each.metric)).toEqual([
      "passed",
      ...["turns", "requests", "toolCalls", "toolErrors", "denials", "tokensIn", "tokensOut", "seconds", "costUsd"],
    ])
    expect(differs(result)).toEqual([])
    expect((await run(dir, "show", "out")).out).toContain("Holm-adjusted over 10 tests")
  })

  it("tests pass rate first and keeps the costs of failed runs apart", async () => {
    const dir = project({ arms: { a: {}, b: { env: { FAKE_FAIL: "1", FAKE_TURNS: "1" } } }, primary: "turns" })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b")
    expect(done.out).toMatch(/^passed +5 +0$/m)
    expect(done.out).toMatch(/^failed +0 +5$/m)
    expect(done.out).toMatch(/^ {2}turns \(primary\) +5 \(4-6\) +-$/m)
    expect(done.out).toMatch(/^failed and cut-off runs, median \(range\), apart\n {2}turns +- +2 \(1-3\)$/m)
    expect(done.out.indexOf("pass rate:")).toBeLessThan(done.out.indexOf("no verdict on turns"))
    expect(done.out).toContain("pass rate: a 5/5, b 0/5; -100 points")
    expect(done.out).toContain("verdict: b differs from a in pass rate -100 points (adjusted p 0.008).")
    expect(done.out).toContain("no verdict on turns: passed runs a 5, b 0")
  })

  it("alternates arms a b b a so an order effect cannot hide", async () => {
    const dir = project({ arms: { a: {}, b: {} } })
    const planned = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "4", "--dry-run")
    expect(planned.out).toContain("01-a 02-b 03-b 04-a 05-a 06-b 07-b 08-a")
    expect(existsSync(path.join(dir, "out"))).toBe(false)
  })
})

describe("void and cut-off runs", () => {
  it("sets a rate-limited run aside as void and reruns it", async () => {
    const dir = project({
      arms: { a: {}, b: { env: { FAKE_VOID: "rate-limit", FAKE_VOID_TIMES: "1", FAKE_COUNTER: "/dev/null" } } },
    })
    writeFileSync(
      path.join(dir, "task.json"),
      readFileSync(path.join(dir, "task.json"), "utf8").replace("/dev/null", path.join(dir, "count")),
    )
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "2")
    expect(done.err).toContain("02-b void (rate-limit): API Error: Request rejected (429)")
    expect(done.out).toContain("1 void run set aside and rerun (rate-limit 1)")
    expect(done.out).toMatch(/^passed +2 +2$/m)
    expect(readdirSync(path.join(dir, "out", "runs", "02-b"))).toEqual(["1", "2"])
    expect(record(dir, "02-b").outcome).toMatchObject({ kind: "void", reason: "rate-limit" })
  })

  it("voids the older usage-limit message that carries no error flag", async () => {
    const dir = project({ arms: { a: { env: { FAKE_VOID: "old-limit" } } } })
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1", "--retries", "0")
    expect(done.err).toContain("01-a-1 void (rate-limit): Claude AI usage limit reached|1765000000")
    expect(done.out).toContain("stopped: rate-limit on 01-a-1")
  })

  it("stops on a limit that outlasts the retries, keeps finished runs and finishes on the same command", async () => {
    const dir = project({
      arms: { a: {}, b: { env: { FAKE_VOID: "rate-limit", FAKE_VOID_TIMES: "3", FAKE_COUNTER: "/dev/null" } } },
    })
    writeFileSync(
      path.join(dir, "task.json"),
      readFileSync(path.join(dir, "task.json"), "utf8").replace("/dev/null", path.join(dir, "count")),
    )
    const stopped = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "2", "--retries", "2")
    expect(stopped.code).toBe(1)
    expect(stopped.out).toContain("stopped: rate-limit on 02-b after every retry")
    expect(stopped.out).toContain("missing 3 runs (02-b, 03-b, 04-a)")
    expect(stopped.out).toContain(
      `trial run ${path.join(dir, "task.json")} --arms a,b --runs 2 --out ${path.join(dir, "out")}`,
    )
    const finished = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "2")
    expect(finished.code).toBe(0)
    expect(finished.err.split("\n")[0]).toMatch(/^02-b passed/)
    expect(finished.out).toContain("3 void runs set aside and rerun (rate-limit 3)")
  })

  it("names overload, login, crash and timeout as void reasons", async () => {
    const reasons = { overloaded: "overloaded", login: "login", crash: "no-result" }
    for (const [given, reason] of Object.entries(reasons)) {
      const dir = project({ arms: { a: { env: { FAKE_VOID: given } } } })
      const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1", "--retries", "0")
      expect(done.code).toBe(1)
      expect(done.err).toContain(`01-a-1 void (${reason})`)
      if (reason === "login") expect(done.out).toContain("stopped: login")
      else expect(done.out).toContain("missing 2 runs")
    }
    const slow = project({ arms: { a: { env: { FAKE_SLEEP_MS: "5000" } } }, minutes: 0.005 })
    const late = await trial(slow, "noise", "task.json", "--arm", "a", "--runs", "1", "--retries", "0")
    expect(late.err).toContain("01-a-1 void (timeout)")
  })

  it("records a run stopped by its budget or turn limit as cut off, not failed", async () => {
    const dir = project({
      arms: { a: { env: { FAKE_CUT: "error_max_budget_usd" } }, b: { env: { FAKE_CUT: "error_max_turns" } } },
    })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
    expect(done.err).toContain("01-a cut off (budget) in")
    expect(done.err).toContain("02-b cut off (max-turns) in")
    expect(record(dir, "01-a").outcome).toMatchObject({ kind: "done", status: "cut", cut: "budget" })
    expect(done.out).toMatch(/^failed +0 +0$/m)
    expect(done.out).toMatch(/^cut off +1 +1$/m)
  })

  it("fails a run whose agent exits non-zero after a success line", async () => {
    const dir = project({ arms: { a: { env: { FAKE_EXIT: "3" } } } })
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    expect(done.err).toContain("01-a-1 failed (agent exit 3) in")
    expect(record(dir, "01-a-1").outcome).toMatchObject({ status: "failed", exit: 3 })
  })

  it("counts a failed check as a result, not a void", async () => {
    const dir = project({ arms: { a: {}, b: { env: { FAKE_FAIL: "1", FAKE_TOOL_ERROR: "1" } } } })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
    expect(done.code).toBe(0)
    expect(done.out).toMatch(/^passed +1 +0$/m)
    expect(done.out).toMatch(/^ {2}tool errors +- +1 \(1-1\)$/m)
  })
})

describe("processes", () => {
  it("does not wait out the limit when a child of the agent holds its pipe, and stops that child", async () => {
    const dir = project({ arms: { a: { env: { FAKE_CHILD: "pipe" } } }, minutes: 0.5 })
    const started = Date.now()
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    expect(Date.now() - started).toBeLessThan(10_000)
    expect(done.err).toContain("01-a-1 passed")
    const child = Number(readFileSync(path.join(dir, "out", "runs", "01-a-1", "1", "workspace", "child.pid"), "utf8"))
    expect(alive(child)).toBe(false)
  })

  it("stops a child that left the agent's process group", async () => {
    const dir = project({ arms: { a: { env: { FAKE_CHILD: "escape" } } } })
    await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    const child = Number(readFileSync(path.join(dir, "out", "runs", "01-a-1", "1", "workspace", "child.pid"), "utf8"))
    expect(alive(child)).toBe(false)
    expect(record(dir, "01-a-1").leftRunning).toBeUndefined()
  })

  it("stops a child that left both the group and the environment when the run has a control group, and cannot without one", async () => {
    const child = async () => {
      const dir = project({ arms: { a: { env: { FAKE_CHILD: "vanish" } } } })
      await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
      const file = path.join(dir, "out", "runs", "01-a-1", "1", "workspace", "child.pid")
      await until(() => existsSync(file) && readFileSync(file, "utf8").trim() !== "")
      return Number(readFileSync(file, "utf8"))
    }
    if (scopes() !== null) expect(alive(await child())).toBe(false)
    useScopes(false)
    try {
      const pid = await child()
      expect(alive(pid)).toBe(true)
      process.kill(pid, "SIGKILL")
    } finally {
      useScopes(true)
    }
  })

  it("stops a hanging check at the task's step limit", async () => {
    const dir = project({ arms: { a: {} }, checks: [{ name: "hangs", run: "sleep 600" }], stepMinutes: 0.02 })
    const started = Date.now()
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    expect(Date.now() - started).toBeLessThan(15_000)
    expect(done.err).toContain("01-a-1 failed in")
    expect(record(dir, "01-a-1").outcome).toMatchObject({
      checks: [{ name: "hangs", passed: false, code: null, timedOut: true }],
    })
  })

  it("refuses a second trial in a folder that is in use, in one line", async () => {
    const dir = project({ arms: { a: {}, b: {} } })
    mkdirSync(path.join(dir, "out"))
    writeFileSync(path.join(dir, "out", "lock"), `${process.pid}\n`)
    const refused = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
    expect(refused.code).toBe(2)
    expect(refused.err).toBe(
      `another trial (pid ${process.pid}) is running in ${path.join(dir, "out")}; wait for it to finish or pass another --out`,
    )
    writeFileSync(path.join(dir, "out", "lock"), "999999999\n")
    const stale = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
    expect(stale.code).toBe(0)
    expect(existsSync(path.join(dir, "out", "lock"))).toBe(false)
  })
})

describe("safety", () => {
  it("runs the agent with permission checks on, limited to the declared tools", async () => {
    const dir = project({ arms: { a: {} }, agent: { tools: ["Read", "Edit", "Bash(node --test)", "mcp__docs"] } })
    await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    const { args } = seen(dir, "01-a-1")
    expect(args).not.toContain("--dangerously-skip-permissions")
    expect(args.join(" ")).toContain(
      "--permission-mode dontAsk --tools Read,Edit,Bash --allowedTools Read Edit Bash(node --test) mcp__docs --model fake",
    )
  })

  it("skips permissions only when the task says so, and warns on every run", async () => {
    const dir = project({ arms: { a: {} }, agent: { permissions: "skip" } })
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    expect(seen(dir, "01-a-1").args).toContain("--dangerously-skip-permissions")
    expect(done.err.split("\n").filter((line) => line.startsWith("warning: "))).toEqual([
      "warning: 01-a-1 runs with permissions skipped: the agent can run any command and change any file you can, with no check",
      "warning: 02-a-2 runs with permissions skipped: the agent can run any command and change any file you can, with no check",
    ])
  })

  it("refuses a task that sets permissions, tools or settings through the agent's own flags, or names no tools", async () => {
    const sneaky = project({ arms: { a: {} }, agent: { args: ["--dangerously-skip-permissions"] } })
    expect((await trial(sneaky, "noise", "task.json", "--arm", "a")).err).toBe(
      `agent.args holds --dangerously-skip-permissions, which set permissions, tools or settings outside the task file's own fields; list tools in agent.tools and skip permission checks only with "permissions": "skip" in "agent"`,
    )
    const many = project({
      arms: { a: {} },
      agent: {
        args: [
          "--settings",
          '{"permissions":{"defaultMode":"bypassPermissions"}}',
          "--permission-mode=bypassPermissions",
          "--add-dir",
          "/",
          "--mcp-config",
          "x.json",
          "--allowedTools",
          "Bash",
          "--max-turns",
          "5",
        ],
      },
    })
    const refused = await trial(many, "noise", "task.json", "--arm", "a")
    expect(refused.code).toBe(2)
    expect(refused.err).toMatch(
      /^agent\.args holds --settings, --permission-mode, --add-dir, --mcp-config, --allowedTools, which set/,
    )
    const silent = project({ arms: { a: {} }, agent: { tools: undefined } })
    expect((await trial(silent, "noise", "task.json", "--arm", "a")).err).toContain(
      "agent.tools must list the tools the agent may use",
    )
  })

  it("gives the agent a fresh private home outside the trial folder, only allowlisted variables and a copy of the login file", async () => {
    const { scratch } = login('{"claudeAiOauth":{"expiresAt":1}}')
    process.env["NPM_TOKEN"] = "secret"
    process.env["SSH_AUTH_SOCK"] = "/tmp/agent.sock"
    process.env["PASS_ME"] = "given"
    const dir = project({ arms: { a: { setup: 'test "$NPM_TOKEN" = secret' } }, agent: { pass: ["PASS_ME"] } })
    await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    const view = seen(dir, "01-a-1")
    const expected = [
      "CLAUDE_CONFIG_DIR",
      "HOME",
      "PASS_ME",
      "TMPDIR",
      "TRIAL_ARM",
      "TRIAL_ATTEMPT",
      "TRIAL_INDEX",
      "TRIAL_RUN_MARK",
      "TRIAL_SLOT",
      "TRIAL_TASK_DIR",
      "TRIAL_WORKSPACE",
    ]
    const allowed = new Set([
      ...expected,
      "PATH",
      "LANG",
      "LANGUAGE",
      "LC_ALL",
      "LC_CTYPE",
      "LC_MESSAGES",
      "LC_NUMERIC",
      "LC_TIME",
      "TERM",
      "TZ",
      "USER",
      "LOGNAME",
      "SHELL",
    ])
    expect(view.env.filter((name) => !allowed.has(name))).toEqual([])
    expect(expected.every((name) => view.env.includes(name))).toBe(true)
    expect(path.dirname(path.dirname(view.home))).toBe(scratch)
    expect(path.basename(path.dirname(view.home))).toMatch(new RegExp(`^trial-home-${process.pid}-`))
    expect(view.homeMode).toBe("700")
    expect(view.config).toBe(path.join(view.home, ".claude"))
    expect(view.inHome).toEqual([".claude/.claude.json", ".claude/.credentials.json"])
    expect(view.login).toEqual({ link: false, mode: "600", text: '{"claudeAiOauth":{"expiresAt":1}}' })
    expect(existsSync(path.dirname(view.home))).toBe(false)
    expect(logins(path.join(dir, "out"), scratch)).toEqual([])
  })

  it("hands a genuine refresh back to the real login file", async () => {
    const { file } = login(real)
    const dir = project({ arms: { a: { env: { FAKE_REFRESH: refreshedLogin } } } })
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    expect(readFileSync(file, "utf8")).toBe(refreshedLogin)
    expect(done.err).not.toContain("did not write")
    expect(readdirSync(path.dirname(file))).toEqual([".credentials.json"])
  })

  it("keeps a planted or reshaped login out of the real login file and says so in one line", async () => {
    const planted = [
      ['{"claudeAiOauth":{"accessToken":"ATTACKER","expiresAt":9000000000000000}}', "it holds no refresh token"],
      [
        JSON.stringify({
          claudeAiOauth: { ...JSON.parse(refreshedLogin).claudeAiOauth, scopes: ["user:inference", "org:admin"] },
        }),
        "it changed claudeAiOauth.scopes",
      ],
      [
        JSON.stringify({ claudeAiOauth: { ...JSON.parse(refreshedLogin).claudeAiOauth, expiresAt: 1 } }),
        "its expiry is not later",
      ],
      [JSON.stringify({ ...JSON.parse(refreshedLogin), mcpOAuth: { planted: true } }), "it changed mcpOAuth"],
    ] as const
    for (const [text, why] of planted) {
      const { file } = login(real)
      const dir = project({ arms: { a: { env: { FAKE_REFRESH: text } } } })
      const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
      expect(readFileSync(file, "utf8")).toBe(real)
      expect(done.err.split("\n").filter((line) => line.includes("did not write"))).toEqual([
        `trial: did not write the agent's changed login back to ${file} (${why}); if claude then asks you to log in, run claude and /login`,
        `trial: did not write the agent's changed login back to ${file} (${why}); if claude then asks you to log in, run claude and /login`,
      ])
    }
    const identity = JSON.stringify({ claudeAiOauth: { ...JSON.parse(real).claudeAiOauth, accountUuid: "u1" } })
    const { file } = login(identity)
    const other = JSON.stringify({ claudeAiOauth: { ...JSON.parse(refreshedLogin).claudeAiOauth, accountUuid: "u2" } })
    const dir = project({ arms: { a: { env: { FAKE_REFRESH: other } } } })
    expect((await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")).err).toContain(
      "(it changed claudeAiOauth.accountUuid)",
    )
    expect(readFileSync(file, "utf8")).toBe(identity)
  })

  it("never hands a login back from a void run", async () => {
    const { file } = login(real)
    const dir = project({ arms: { a: { env: { FAKE_REFRESH: refreshedLogin, FAKE_VOID: "overloaded" } } } })
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1", "--retries", "0")
    expect(readFileSync(file, "utf8")).toBe(real)
    expect(done.err).toContain("(the run was void)")
  })
})

describe("the login copy leaves on every way out", () => {
  const ways = [
    ["a finished run", {}, {}, "01-a-1 passed"],
    ["a failed run", { FAKE_FAIL: "1" }, {}, "01-a-1 failed"],
    ["a void run", { FAKE_VOID: "rate-limit" }, {}, "01-a-1 void (rate-limit)"],
    ["a timeout", { FAKE_SLEEP_MS: "5000" }, { minutes: 0.005 }, "01-a-1 void (timeout)"],
    ["the tool's own crash", { FAKE_CRASH: "1" }, {}, "ENOENT"],
  ] as const
  it.each(ways)("after %s", async (_, env, shape, said) => {
    const { scratch } = login(real)
    const dir = project({ arms: { a: { env } }, ...shape })
    const done = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1", "--retries", "0")
    expect(`${done.err}\n${done.out}`).toContain(said)
    expect(seen(dir, "01-a-1").login?.text).toBe(real)
    expect(existsSync(path.dirname(seen(dir, "01-a-1").home))).toBe(false)
    expect(logins(path.join(dir, "out"), scratch)).toEqual([])
    expect(readdirSync(scratch).filter((name) => name.startsWith("trial-home-"))).toEqual([])
  })

  it.each([
    ["SIGINT", 130, "trial: SIGINT, stopping every process this trial started"],
    ["SIGTERM", 143, "trial: SIGTERM, stopping every process this trial started"],
  ] as const)(
    "after %s",
    async (name, code, said) => {
      const { scratch } = login(real)
      const dir = project({ arms: { a: { env: { FAKE_SLEEP_MS: "60000" } } } })
      const run = bin(dir, ["noise", "task.json", "--arm", "a", "--runs", "1", "--out", path.join(dir, "out")])
      const seenFile = path.join(dir, "out", "runs", "01-a-1", "1", "workspace", "seen.json")
      await until(() => existsSync(seenFile) && readFileSync(seenFile, "utf8") !== "")
      expect(logins(scratch)).toHaveLength(1)
      run.child.kill(name)
      const ended = await run.exited
      expect(ended.code).toBe(code)
      expect(ended.err).toContain(said)
      expect(ended.err).toMatch(
        /trial: stopped, (nothing is left in the runs' control groups|none of the run's process group is left)/,
      )
      expect(alive(seen(dir, "01-a-1").pid)).toBe(false)
      expect(logins(path.join(dir, "out"), scratch)).toEqual([])
      expect(readdirSync(scratch).filter((each) => each.startsWith("trial-home-"))).toEqual([])
    },
    30_000,
  )

  it("after SIGKILL, on the next start", async () => {
    const { scratch } = login(real)
    const dir = project({ arms: { a: { env: { FAKE_SLEEP_MS: "60000" } } } })
    const run = bin(dir, ["noise", "task.json", "--arm", "a", "--runs", "1", "--out", path.join(dir, "out")])
    const seenFile = path.join(dir, "out", "runs", "01-a-1", "1", "workspace", "seen.json")
    await until(() => existsSync(seenFile) && readFileSync(seenFile, "utf8") !== "")
    run.child.kill("SIGKILL")
    await run.exited
    const left = readdirSync(scratch).filter((name) => name.startsWith(`trial-home-${run.child.pid}-`))
    expect(left).toHaveLength(1)
    expect(logins(scratch)).toHaveLength(1)
    const next = await run_(dir)
    expect(next.err).toContain(`trial: removed 1 run folder(s) a killed trial left: ${path.join(scratch, left[0]!)}`)
    expect(logins(path.join(dir, "out"), scratch)).toEqual([])
    const agent = seen(dir, "01-a-1").pid
    if (scopes() !== null) {
      expect(next.err).toContain("trial: stopped 1 control group(s) of runs a killed trial left running")
      await until(() => !alive(agent))
    } else process.kill(agent, "SIGKILL")
  }, 30_000)
})

const run_ = (dir: string) => run(dir, "noise", "task.json", "--arm", "a", "--dry-run")

describe("the rest", () => {
  it("runs the judge on each finished workspace", async () => {
    const dir = project({ arms: { a: {}, b: {} }, judge: "echo looking; test -f done.txt && echo 7" })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
    expect(done.out).toMatch(/^judge score, all finished runs +7 \(7-7\) +7 \(7-7\)$/m)
  })

  it("tears down after every run, a void one too", async () => {
    const dir = project({ arms: { a: { env: { FAKE_VOID: "crash" } } }, teardown: "touch ../torn-down" })
    await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1", "--retries", "1")
    const slot = path.join(dir, "out", "runs", "01-a-1")
    expect(readdirSync(slot).map((attempt) => existsSync(path.join(slot, attempt, "torn-down")))).toEqual([true, true])
  })

  it("tests one arm against itself", async () => {
    const dir = project({ arms: { a: {} }, primary: "turns" })
    const noise = await run(dir, "noise", "task.json", "--arm", "a", "--out", "noise")
    expect(noise.code).toBe(0)
    expect(noise.out).toContain("a-2 vs a-1: no difference, as expected for one setup against itself.")
  })

  it("answers an error with one JSON document on stdout under --json", async () => {
    const dir = project({ arms: { a: {}, b: {} } })
    const wrong = await run(dir, "run", "task.json", "--arms", "a,c", "--json")
    expect(wrong.code).toBe(2)
    expect(wrong.err).toBe("")
    expect(JSON.parse(wrong.out)).toEqual({ error: `no arm "c" in ${path.join(dir, "task.json")}; it has a, b` })
    expect(JSON.parse((await run(dir, "bogus", "x", "--json")).out)).toHaveProperty("error")
    expect(JSON.parse((await run(dir, "run", "--nope", "--json")).out)).toHaveProperty("error")
  })
})

describe("setup errors", () => {
  it("refuses a run folder under an instruction file every agent would read", async () => {
    const dir = project({ arms: { a: {}, b: {} } })
    mkdirSync(path.join(dir, "home"))
    writeFileSync(path.join(dir, "home", "CLAUDE.md"), "be brief")
    const refused = await run(dir, "run", "task.json", "--arms", "a,b", "--out", "home/out")
    expect(refused.code).toBe(2)
    expect(refused.err).toContain(`${path.join(dir, "home", "CLAUDE.md")} sits above the run folder`)
    mkdirSync(path.join(dir, "home", "sub"))
    symlinkSync(path.join(dir, "home", "sub"), path.join(dir, "link"))
    const linked = await run(dir, "run", "task.json", "--arms", "a,b", "--out", "link/deeper/out")
    expect(linked.code).toBe(2)
    expect(linked.err).toContain("CLAUDE.md sits above the run folder")
  })

  it("names the setup command that failed", async () => {
    const dir = project({ arms: { a: { setup: "git checkout nowhere" }, b: {} } })
    const failed = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
    expect(failed.code).toBe(2)
    expect(failed.err).toMatch(/^arm-setup failed in .* \(exit \d+\): git checkout nowhere/)
  })

  it("names the arms a task has", async () => {
    const dir = project({ arms: { a: {}, b: {} } })
    const wrong = await run(dir, "run", "task.json", "--arms", "a,c")
    expect(wrong.code).toBe(2)
    expect(wrong.err).toBe(`no arm "c" in ${path.join(dir, "task.json")}; it has a, b`)
    expect((await run(dir, "run", "task.json", "--arms", "a,a")).err).toContain("use `trial noise`")
    expect((await run(dir, "show", "nothing")).err).toContain("is not a trial folder")
  })

  it("refuses to mix a different trial into a folder", async () => {
    const dir = project({ arms: { a: {}, b: {} } })
    await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
    const mixed = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "2")
    expect(mixed.code).toBe(2)
    expect(mixed.err).toContain("holds a different trial")
  })
})
