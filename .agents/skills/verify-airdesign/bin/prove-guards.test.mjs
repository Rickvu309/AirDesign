import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { guardsBox } from "./prove-guards.mjs"

const repoWith = (exit, lines) => {
  const repo = mkdtempSync(path.join(os.tmpdir(), "prove-guards-"))
  mkdirSync(path.join(repo, "tooling/vitest"), { recursive: true })
  mkdirSync(path.join(repo, "tooling/land-pull"), { recursive: true })
  writeFileSync(
    path.join(repo, "tooling/vitest/guards-on-base.mjs"),
    `export const guardsOnBase = async ({ say, folder, base }) => { for (const line of ${JSON.stringify(lines)}) say(line.replace("{folder}", folder).replace("{base}", base)); return ${String(exit)} }\n`,
  )
  writeFileSync(path.join(repo, "tooling/land-pull/land-git.mjs"), "export const runner = () => () => ({})\n")
  return repo
}
const ctx = (repo) => ({ repo, base: "f8393e45de", ran: { trees: Promise.resolve({ main: "/m", head: "/h" }) } })

describe("the guards box", () => {
  it("runs the guards-on-base check in the head's tree, not the author's checkout", async () => {
    const done = await guardsBox(ctx(repoWith(0, ["ran in {folder} against {base}"])))
    expect(done).toEqual({ status: "PASS", evidence: "ran in /h against f8393e45de" })
  })

  it("fails with each guard that passes on the base", async () => {
    const done = await guardsBox(
      ctx(
        repoWith(1, [
          "fails on base  a.test.ts: 1 of 2 tests fail there",
          "PASSES ON BASE tests/storm: storm keeps every rule",
          "guards-on-base: 2 compared",
        ]),
      ),
    )
    expect(done.status).toBe("FAIL")
    expect(done.evidence).toBe("guards-on-base: 2 compared\n  PASSES ON BASE tests/storm: storm keeps every rule")
    expect(done.rerun).toBe("pnpm check:guards")
  })

  it("is not run in a checkout without guards-on-base", async () => {
    const repo = mkdtempSync(path.join(os.tmpdir(), "prove-guards-"))
    expect((await guardsBox(ctx(repo))).status).toBe("NOT RUN")
  })
})
