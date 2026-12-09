import "./test-home.ts"
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { keepEnvironment, project, record, run, seen, trial } from "./fixture.ts"

vi.setConfig({ testTimeout: 30_000 })

keepEnvironment()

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
    expect(done.err).toContain("01-a-1 void (usage-limit): Claude AI usage limit reached|1765000000")
    expect(done.out).toContain("stopped: usage-limit on 01-a-1")
  })

  it("stops at the first usage limit without a retry", async () => {
    const dir = project({ arms: { a: {}, b: { env: { FAKE_VOID: "usage-limit" } } } })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "2", "--retries", "2")
    expect(done.code).toBe(1)
    expect(done.err).toContain("02-b void (usage-limit): You've hit your weekly limit")
    expect(done.out).toContain("stopped: usage-limit on 02-b; finished runs are kept")
    expect(readdirSync(path.join(dir, "out", "runs", "02-b"))).toEqual(["1"])
  })

  it("asks the model once in the agent's own environment before any setup, and stops plainly when it does not answer", async () => {
    for (const [given, said] of [
      ["usage-limit", "usage-limit: You've hit your weekly limit"],
      ["login", "login: Not logged in"],
    ]) {
      const dir = project({ setup: "touch set-up.txt", arms: { a: {}, b: { env: { FAKE_PROBE: given! } } } })
      const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
      expect(done.code).toBe(2)
      expect(done.err).toContain(`arm b's agent did not answer one request before setup (${said!}`)
      expect(existsSync(path.join(dir, "out", "runs"))).toBe(false)
    }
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

describe("the commit each arm measures", () => {
  const recordAt = (dir: string, slot: string) => path.join(dir, "out", "runs", slot, "1", "record.json")
  const headOf = (dir: string, slot: string) =>
    (JSON.parse(readFileSync(recordAt(dir, slot), "utf8")) as { head?: string }).head
  const halfway = async (setup: string) => {
    process.env["BUILD"] = "c1"
    const dir = project({ arms: { a: { setup } } })
    expect((await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")).code).toBe(0)
    rmSync(path.join(dir, "out", "runs", "02-a-2"), { recursive: true })
    process.env["BUILD"] = "c2"
    return dir
  }

  it("pins each arm to the commit its first run was built from and rebuilds there on resume", async () => {
    const dir = await halfway('echo "${TRIAL_COMMIT:-$BUILD}" > "$TRIAL_HEAD_FILE"')
    expect(JSON.parse(readFileSync(path.join(dir, "out", "plan.json"), "utf8")).heads).toEqual({ a: "c1" })
    expect(seen(dir, "01-a-1").vars.commit).toBeUndefined()
    expect((await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")).code).toBe(0)
    expect(seen(dir, "02-a-2").vars.commit).toBe("c1")
    expect([headOf(dir, "01-a-1"), headOf(dir, "02-a-2")]).toEqual(["c1", "c1"])
  })

  it("refuses a run whose setup built another commit than the trial pinned", async () => {
    const dir = await halfway('echo "$BUILD" > "$TRIAL_HEAD_FILE"')
    const refused = await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    expect(refused.code).toBe(2)
    expect(refused.err).toContain("setup built c2 for arm a, but this trial pinned it to c1")
    expect(existsSync(recordAt(dir, "02-a-2"))).toBe(false)
  })

  it("will not tally one arm's runs from different commits, and names them", async () => {
    const dir = await halfway('echo "${TRIAL_COMMIT:-$BUILD}" > "$TRIAL_HEAD_FILE"')
    await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
    const file = recordAt(dir, "02-a-2")
    writeFileSync(file, readFileSync(file, "utf8").replace('"head": "c1"', '"head": "c9"'))
    const shown = await run(dir, "show", "out")
    expect(shown.code).toBe(2)
    expect(shown.err).toBe(
      "arm a ran on 2 commits: c1 (01-a-1), c9 (02-a-2); a trial measures one commit per arm, so start a new --out",
    )
  })
})
