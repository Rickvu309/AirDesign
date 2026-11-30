import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { CardError, cards, checklistOf, digest, parseCard, sheetOf } from "./cards.js"

const register = new Map([
  ["READ", { id: "READ", read: "full" }],
  ["SKIMMED", { id: "SKIMMED", read: "summary" }],
  ["LOST", { id: "LOST", read: "unreachable" }],
])
const rule = (id: string, source = "READ", basis = "standard") => ({
  id,
  rule: `Is ${id} so?`,
  source: { id: source, section: "1" },
  basis,
})
const good = {
  name: "Sample",
  kind: "block",
  references: [{}, {}, {}],
  rules: ["a", "b", "c", "d", "e"].map((id) => rule(id)),
  measures: [{ id: "size", how: "Read it.", min: 1, max: 2, unit: "px" }],
}
const refused = (card: object) => () => parseCard("sample", card, register)
const writeSource = (dir: string, file: string, source: { id: string; read: string }) => {
  const folder = join(dir, "register")
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, file), JSON.stringify(source))
}
const writeRegister = (dir: string, sources: Iterable<{ id: string; read: string }>) => {
  for (const source of sources) writeSource(dir, `${source.id}.json`, source)
}

describe("a quality card", () => {
  it("parses every card in the repo, the KPI card with its seven rules", () => {
    expect(cards().get("kpi")?.rules).toHaveLength(7)
  })

  it("takes rules cited to sources read in full or in summary", () => {
    expect(parseCard("sample", { ...good, rules: [...good.rules, rule("f", "SKIMMED")] }, register).rules).toHaveLength(
      6,
    )
  })

  it("refuses a rule cited to a source that was not read or is not in the register", () => {
    expect(refused({ ...good, rules: [...good.rules, rule("f", "LOST")] })).toThrow(CardError)
    expect(refused({ ...good, rules: [...good.rules, rule("f", "NOWHERE")] })).toThrow(CardError)
  })

  it("refuses a basis outside the four", () => {
    expect(refused({ ...good, rules: [...good.rules, rule("f", "READ", "taste")] })).toThrow(CardError)
    for (const basis of ["standard", "references", "measured, no published source", "convention"])
      expect(refused({ ...good, rules: [...good.rules, rule("f", "READ", basis)] })).not.toThrow()
  })

  it("refuses fewer than 5 or more than 10 rules, and fewer than 3 or more than 5 references", () => {
    expect(refused({ ...good, rules: good.rules.slice(0, 4) })).toThrow(CardError)
    expect(refused({ ...good, rules: [..."abcdefghijk"].map((id) => rule(id)) })).toThrow(CardError)
    expect(refused({ ...good, references: [{}, {}] })).toThrow(CardError)
    expect(refused({ ...good, references: [{}, {}, {}, {}, {}, {}] })).toThrow(CardError)
  })

  it("refuses a measure whose min is above its max", () => {
    expect(refused({ ...good, measures: [{ id: "size", how: "Read it.", min: 3, max: 2, unit: "px" }] })).toThrow(
      CardError,
    )
  })

  it("refuses two cards that share a rule id", () => {
    const dir = mkdtempSync(join(tmpdir(), "cards-"))
    writeRegister(dir, register.values())
    writeFileSync(join(dir, "one.json"), JSON.stringify(good))
    writeFileSync(join(dir, "two.json"), JSON.stringify({ ...good, kind: "part" }))
    expect(() => cards(dir)).toThrow(CardError)
  })

  it("reads one source entry from each register file", () => {
    const dir = mkdtempSync(join(tmpdir(), "cards-"))
    writeRegister(dir, register.values())
    writeFileSync(join(dir, "one.json"), JSON.stringify(good))
    expect(cards(dir).has("one")).toBe(true)
  })

  it("refuses two source files with the same id", () => {
    const dir = mkdtempSync(join(tmpdir(), "cards-"))
    writeSource(dir, "READ.json", { id: "READ", read: "full" })
    writeSource(dir, "COPY.json", { id: "READ", read: "summary" })
    expect(() => cards(dir)).toThrow(CardError)
  })

  it("refuses a source file whose name differs from its id", () => {
    const dir = mkdtempSync(join(tmpdir(), "cards-"))
    writeSource(dir, "READ.json", { id: "OTHER", read: "full" })
    expect(() => cards(dir)).toThrow(CardError)
  })

  it("refuses a card citing a source with no register file", () => {
    const dir = mkdtempSync(join(tmpdir(), "cards-"))
    writeRegister(dir, register.values())
    writeFileSync(
      join(dir, "one.json"),
      JSON.stringify({ ...good, rules: [rule("a", "NOWHERE"), ...good.rules.slice(1)] }),
    )
    expect(() => cards(dir)).toThrow(CardError)
  })
})

describe("a block's checklist", () => {
  it("holds the block card's rules, then the rules of the carded parts it draws with", () => {
    const checklist = checklistOf("kpi")
    expect(checklist.filter(({ card }) => card === "kpi").map(({ id }) => id)).toEqual(
      cards()
        .get("kpi")
        ?.rules.map(({ id }) => id),
    )
    expect(new Set(checklist.map(({ card }) => card))).toEqual(new Set(["kpi", "label"]))
  })

  it("takes a part's rules only from a part card, so a part named like a block adds none of that block's rules", () => {
    const checklist = checklistOf("column")
    expect(new Set(checklist.map(({ card }) => card))).toEqual(new Set(["column", "header", "label", "value-label"]))
    expect(checklistOf("bar").filter(({ card }) => card === "bar")).toHaveLength(cards().get("bar")!.rules.length)
  })

  it("leaves out the part rules a block card answers instead, and keeps the block rule that replaces them", () => {
    const ids = checklistOf("scorecard").map(({ id }) => id)
    expect(cards().get("scorecard")?.instead).toEqual(["cell-missing"])
    expect(ids).not.toContain("cell-missing")
    expect(ids).toContain("scorecard-complete-ratings")
    expect(ids).toContain("cell-text-alignment")
  })

  it("refuses an instead that names no part rule the block draws with", () => {
    const all = new Map(cards())
    const card = all.get("scorecard")!
    all.set("scorecard", { ...card, instead: ["label-horizontal", "bar-zero-baseline"] })
    expect(() => checklistOf("scorecard", all)).toThrow(CardError)
  })

  it("refuses a block with no card", () => {
    expect(() => checklistOf("kpi", new Map())).toThrow(CardError)
  })
})

describe("a digest", () => {
  it("names the content, not the order of keys", () => {
    expect(digest({ a: 1, b: [{ c: 2, d: 3 }] })).toBe(digest({ b: [{ d: 3, c: 2 }], a: 1 }))
    expect(digest({ a: 1 })).not.toBe(digest({ a: 2 }))
  })

  it("changes the KPI checklist digest when a rule's question changes", () => {
    const all = cards()
    const kpi = all.get("kpi")!
    const asked = new Map(all).set("kpi", {
      ...kpi,
      rules: kpi.rules.map((each, i) => (i === 0 ? { ...each, rule: "Changed?" } : each)),
    })
    expect(sheetOf("kpi", asked).checklist).not.toBe(sheetOf("kpi", all).checklist)
    expect(sheetOf("kpi", asked).definition).toBe(sheetOf("kpi", all).definition)
  })
})
