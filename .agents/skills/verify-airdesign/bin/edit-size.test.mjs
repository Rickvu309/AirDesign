import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { editFaults, growth, sizeFaults, totals } from "./edit-size.mjs"
import { measured } from "./edit-world.mjs"
import { growthExcuses, readSize } from "./prove-edits.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..")
const landing = (once, writes, bytes, more = {}) => ({ once, writes, rows: writes, bytes, ms: 1, ok: true, ...more })

describe("the size box", () => {
  it("adds up each request and keeps the largest", () => {
    expect(totals([landing("a1", 3, 100), landing("a2", 5, 900, { ok: false })])).toEqual({
      edits: 2,
      writes: 8,
      rows: 8,
      bytes: 1000,
      ms: 2,
      largest: 900,
      refused: 1,
    })
  })

  it("fails a request past the server's limit and a total that grows past the factor", () => {
    const main = totals([landing("a1", 1000, 50_000)])
    expect(sizeFaults({ main, head: main, limit: 1_000_000 })).toEqual([])
    expect(sizeFaults({ main, head: totals([landing("a1", 1000, 1_200_000)]), limit: 1_000_000 })[0]).toBe(
      "a request of 1,200,000 bytes passes the server's limit of 1,000,000",
    )
    const grown = sizeFaults({ main, head: totals([landing("a1", 3000, 60_000)]), limit: 1_000_000 })
    expect(grown).toEqual(["writes grew 3.0x over main (1,000 to 3,000), more than 2x"])
  })

  it("matches each edit to main's by its once, so a heal main sends later does not hide the undo that grew", () => {
    const main = [landing("a1-0001", 997, 45_901), landing("a1-0002", 997, 73_735), landing("a1-0003", 1992, 117_410)]
    const head = [landing("a1-0001", 997, 45_901), landing("a1-0002", 2989, 191_043)]
    expect(sizeFaults({ main: totals(main), head: totals(head), limit: 1_000_000 })).toEqual([])
    expect(editFaults(main, head)).toEqual([
      "edit a1-0002 grew over main: 997 writes 73.7 KB to 2989 writes 191.0 KB (3.0x writes, 2.6x bytes)",
    ])
  })

  it("lets a small edit double without failing", () => {
    expect(growth.factor).toBe(2)
    expect(editFaults([landing("a1", 2, 400)], [landing("a1", 6, 1200)])).toEqual([])
  })

  it("prints the failing scenario with both sides and the steps, and the command for it alone", () => {
    const row = (faults) => ({
      scenario: "undo",
      layers: 1000,
      main: totals([landing("a1", 10, 1000)]),
      head: totals([landing("a1", 30, 3000)]),
      faults,
      log: ["a delete", "a undo"],
    })
    expect(readSize({ rows: [row([])] }, () => "again").status).toBe("PASS")
    const failed = readSize({ rows: [row(["edit a1 grew"])] }, (scenario) => `again ${scenario}`)
    expect(failed.status).toBe("FAIL")
    expect(failed.evidence).toContain("undo at 1,000 layers: edit a1 grew")
    expect(failed.evidence).toContain("steps: a delete; a undo")
    expect(failed.rerun).toBe("again undo")
  })

  it("counts a request in UTF-8 bytes, as the server's body limit does", async () => {
    const world = { landings: [] }
    const body = {
      deck: "storm",
      edit: { once: "a1", writes: [{ node: "w:4", prop: "name", value: "Tổng doanh thu 📈" }] },
    }
    await measured(world, { edit: async () => ({ ok: true }) }).edit(body)
    expect(world.landings[0].bytes).toBe(Buffer.byteLength(JSON.stringify(body)))
    expect(world.landings[0].bytes).toBeGreaterThan(JSON.stringify(body).length)
  })

  it("excuses growth a commit names on purpose and shows it, but never a request past the limit", () => {
    const row = (scenario, faults) => ({
      scenario,
      layers: 1000,
      main: totals([landing("a1", 10, 1000)]),
      head: totals([landing("a1", 30, 3000)]),
      faults,
      log: ["a undo"],
    })
    const excuses = growthExcuses("Heal on undo\n\nGrows on purpose: undo: the heal rides with the undo\n")
    expect(excuses).toEqual([{ scenario: "undo", why: "the heal rides with the undo" }])
    const grown = readSize(
      { rows: [row("undo", ["edit a1 grew over main: 10 writes to 30 writes"])] },
      () => "again",
      excuses,
    )
    expect(grown.status).toBe("PASS")
    expect(grown.evidence).toContain("grows on purpose: undo at 1,000 layers: edit a1 grew over main")
    expect(grown.evidence).toContain("the heal rides with the undo")
    const failed = readSize(
      { rows: [row("delete", ["edit a1 grew over main: 10 writes to 30 writes"])] },
      () => "again",
      excuses,
    )
    expect(failed.status).toBe("FAIL")
    expect(failed.evidence).toContain('"Grows on purpose: delete: <why>"')
    const tooBig = readSize(
      { rows: [row("undo", ["a request of 1,200,000 bytes passes the server's limit of 1,000,000"])] },
      () => "again",
      excuses,
    )
    expect(tooBig.status).toBe("FAIL")
  })

  it("measures this checkout against itself at a small size with no growth", () => {
    const answer = JSON.parse(
      execFileSync(
        process.execPath,
        [
          ".agents/skills/verify-airdesign/bin/edit-size.mjs",
          "--main",
          repo,
          "--head",
          repo,
          "--layers",
          "100",
          "--scenario",
          "undo of a delete after a style switch",
        ],
        { cwd: repo, encoding: "utf8" },
      ),
    )
    expect(answer.rows).toHaveLength(1)
    expect(answer.rows[0].faults).toEqual([])
    expect(answer.rows[0].head.writes).toBe(answer.rows[0].main.writes)
    expect(answer.rows[0].head.writes).toBeGreaterThan(100)
  }, 60_000)
})
