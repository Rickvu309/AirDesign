import "./test-home.ts"
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { keepEnvironment, project, run, seen, trial } from "./fixture.ts"

vi.setConfig({ testTimeout: 30_000 })

keepEnvironment()

const withBriefs = (prompt: string, briefs: Readonly<Record<string, string>>) => {
  const dir = project({ arms: { a: {}, b: {} } })
  const file = path.join(dir, "task.json")
  const task = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>
  writeFileSync(file, JSON.stringify({ ...task, prompt, briefs: "briefs" }))
  mkdirSync(path.join(dir, "briefs"))
  for (const [name, words] of Object.entries(briefs))
    writeFileSync(path.join(dir, "briefs", `${name}.md`), `${words}\n`)
  return dir
}

describe("briefs", () => {
  it("runs each arm on each brief, with the brief's words in the prompt", async () => {
    const dir = withBriefs("Make one slide. {brief} Write done.txt.", { column: "Chart sales.", table: "Table costs." })
    const done = await trial(dir, "run", "task.json", "--arms", "a,b", "--runs", "1")
    expect(done.code).toBe(0)
    const slots = readdirSync(path.join(dir, "out", "runs")).toSorted()
    expect(slots).toEqual(["01-column-a", "02-column-b", "03-table-a", "04-table-b"])
    expect(seen(dir, "02-column-b").args[1]).toBe("Make one slide. Chart sales. Write done.txt.")
    expect(seen(dir, "03-table-a").args[1]).toBe("Make one slide. Table costs. Write done.txt.")
    expect(seen(dir, "03-table-a").env).toContain("TRIAL_BRIEF")
  })

  it("refuses briefs without a place for them in the prompt", async () => {
    const dir = withBriefs("Make one slide.", { column: "Chart sales." })
    const refused = await run(dir, "run", "task.json", "--arms", "a,b", "--dry-run")
    expect(refused.code).toBe(2)
    expect(refused.err).toContain("needs {brief} in its prompt")
  })
})
