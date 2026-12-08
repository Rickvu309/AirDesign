import "./test-home.ts"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { scopes, useScopes } from "./exec.ts"
import { alive, keepEnvironment, project, record, trial, until } from "./fixture.ts"

vi.setConfig({ testTimeout: 30_000 })

keepEnvironment()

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
    const children = async () => {
      const dir = project({ arms: { a: { env: { FAKE_CHILD: "vanish" } } } })
      await trial(dir, "noise", "task.json", "--arm", "a", "--runs", "1")
      const files = ["01-a-1", "02-a-2"].map((slot) =>
        path.join(dir, "out", "runs", slot, "1", "workspace", "child.pid"),
      )
      await until(() => files.every((file) => existsSync(file) && readFileSync(file, "utf8").trim() !== ""))
      return files.map((file) => Number(readFileSync(file, "utf8")))
    }
    if (scopes() !== null) expect((await children()).map(alive)).toEqual([false, false])
    useScopes(false)
    try {
      const pids = await children()
      expect(pids.map(alive)).toEqual([true, true])
      for (const pid of pids) process.kill(pid, "SIGKILL")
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
