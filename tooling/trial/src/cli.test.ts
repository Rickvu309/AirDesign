import "./test-home.ts"
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { runCli } from "./cli.ts"
import { keepEnvironment, project, run, trial } from "./fixture.ts"

vi.setConfig({ testTimeout: 30_000 })

keepEnvironment()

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

  it("refuses an --out a reboot wipes and names a place that lasts", async () => {
    const dir = project({ arms: { a: {} } })
    for (const [out, root] of [
      ["/tmp/trial-x", "/tmp"],
      ["/var/tmp/a/b", "/var/tmp"],
      ["/dev/shm/trial-x", "/dev/shm"],
    ]) {
      const err: string[] = []
      const code = await runCli(
        ["noise", "task.json", "--arm", "a", "--out", out!, "--dry-run"],
        { out: () => {}, err: (line) => err.push(line) },
        { cwd: dir },
      )
      expect([code, err.join("\n")]).toEqual([
        2,
        `--out ${out} sits under ${root}, which a reboot wipes; pass a folder that lasts, such as ~/trials/fake`,
      ])
    }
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

  it("runs every arm on --model and refuses to finish the folder on another model", async () => {
    const dir = project({ arms: { a: {}, b: {} } })
    const args = ["run", "task.json", "--arms", "a,b", "--runs", "1"]
    await trial(dir, ...args, "--model", "claude-haiku-5-5")
    const models = readdirSync(path.join(dir, "out", "runs")).map((slot) => {
      const seen = path.join(dir, "out", "runs", slot, "1", "workspace", "seen.json")
      const { args: given } = JSON.parse(readFileSync(seen, "utf8")) as { args: string[] }
      return given[given.indexOf("--model") + 1]
    })
    expect(models).toEqual(["claude-haiku-5-5", "claude-haiku-5-5"])
    const other = await trial(dir, ...args, "--model", "claude-opus-5-5")
    expect(other.code).toBe(2)
    expect(other.err).toContain("holds a different trial")
    expect((await trial(dir, ...args, "--model", "claude-haiku-5-5")).code).toBe(0)
  })
})
