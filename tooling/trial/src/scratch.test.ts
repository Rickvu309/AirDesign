import "./test-home.ts"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { scopes } from "./exec.ts"
import { alive, bin, keepEnvironment, login, logins, project, real, run, seen, trial, until } from "./fixture.ts"

vi.setConfig({ testTimeout: 30_000 })

keepEnvironment()

const run_ = (dir: string) => run(dir, "noise", "task.json", "--arm", "a", "--dry-run")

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
      const dir = project({
        arms: { a: { env: { FAKE_SLEEP_MS: "60000" } } },
        teardown: 'touch "$TRIAL_WORKSPACE/../torn-down"',
      })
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
      expect(existsSync(path.join(dir, "out", "runs", "01-a-1", "1", "torn-down"))).toBe(true)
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
