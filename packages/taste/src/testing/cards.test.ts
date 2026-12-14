import { sampleOf } from "./samples.js"
import * as doom from "@airdesign/doom"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
  acceptsFrozenChecklist,
  CardError,
  cards,
  checklistOf,
  digest,
  drawingsOf,
  ownCode,
  parseCard,
  sheetOf,
  sheetsOf,
  type Rule,
} from "./cards.js"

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
  it("keeps the second cue on categorical legends and scopes it off the calendar's sequential key", () => {
    const ids = (name: string) => checklistOf(name).map(({ id }) => id)
    expect(ids("calendar-heat-map")).toContain("legend-contrast")
    expect(ids("calendar-heat-map")).not.toContain("legend-second-cue")
    expect(ids("bubble")).toContain("legend-second-cue")
  })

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
    expect(new Set(checklist.map(({ card }) => card))).toEqual(
      new Set(["column", "header", "label", "value-label", "source-line"]),
    )
    expect(checklistOf("bar").filter(({ card }) => card === "bar")).toHaveLength(cards().get("bar")!.rules.length)
  })

  it("takes a scoped part rule when the block declares any of its exhibit kinds", () => {
    const all = new Map(cards())
    const column = all.get("column")!
    const header = all.get("header")!
    all.set("header", {
      ...header,
      rules: header.rules.map((rule) =>
        rule.id === "header-present" ? { ...rule, scope: ["statistical-chart", "ibcs"] } : rule,
      ),
    })
    const ids = () => checklistOf("column", all).map(({ id }) => id)
    all.set("column", { ...column, exhibits: [] })
    expect(ids()).not.toContain("header-present")
    expect(ids()).toContain("header-contrast")
    all.set("column", { ...column, exhibits: ["c4"] })
    expect(ids()).not.toContain("header-present")
    all.set("column", { ...column, exhibits: ["ibcs"] })
    expect(ids()).toContain("header-present")
  })

  it("keeps C4 checks on the system context and statistical chart checks on a column", () => {
    const all = cards()
    const ids = (name: string) => checklistOf(name, all).map(({ id }) => id)
    expect(ids("system-context")).toEqual(expect.arrayContaining(["header-scope", "node-type"]))
    expect(ids("system-context")).not.toContain("node-gateway")
    expect(ids("column")).toEqual(expect.arrayContaining(["header-present", "header-statistical-context"]))
    expect(ids("column")).not.toContain("header-scope")
    expect(ids("five-forces")).not.toContain("node-type")
  })

  it("refuses an empty or unknown scope on a part rule and an unknown block exhibit", () => {
    for (const scope of [[], ["unknown"]])
      expect(refused({ ...good, kind: "part", rules: [{ ...good.rules[0], scope }, ...good.rules.slice(1)] })).toThrow(
        CardError,
      )
    expect(refused({ ...good, exhibits: ["unknown"] })).toThrow(CardError)
  })

  it("includes applicable source-line rules when a judged default sample shows a source", () => {
    const all = cards()
    expect(
      checklistOf("line", all)
        .filter(({ card }) => card === "source-line")
        .map(({ id }) => id),
    ).toEqual(["source-line-specific", "source-line-contrast"])
    expect(checklistOf("statement", all).some(({ card }) => card === "source-line")).toBe(false)
  })

  it("leaves out the part rules a block card answers instead, and keeps the block rule that replaces them", () => {
    const ids = checklistOf("scorecard").map(({ id }) => id)
    expect(cards().get("scorecard")?.instead).toEqual(["cell-missing"])
    expect(ids).not.toContain("cell-missing")
    expect(ids).toContain("scorecard-complete-ratings")
    expect(ids).toContain("cell-contrast")
  })

  it("uses the scenario rule for grouped columns and keeps the general series rule on the default sheet", () => {
    const all = cards()
    const base = checklistOf("column", all)
    const grouped = checklistOf("column", all, "grouped")
    expect(base.map(({ id }) => id)).toContain("column-series")
    expect(grouped.map(({ id }) => id)).not.toContain("column-series")
    expect(grouped).toContainEqual(expect.objectContaining({ id: "column-grouped-time", variants: ["grouped"] }))
  })

  it("refuses an instead that names no part rule the block draws with", () => {
    const all = new Map(cards())
    const card = all.get("scorecard")!
    all.set("scorecard", { ...card, instead: ["label-horizontal", "bar-zero-baseline"] })
    expect(() => checklistOf("scorecard", all)).toThrow(CardError)
  })

  it("accepts an instead that names a part rule only the block's poster draws with, and drops it from both sheets", () => {
    const all = cards()
    expect(all.get("rag-pipeline")?.instead).toEqual(["legend-only-if-needed"])
    expect(checklistOf("rag-pipeline", all).map(({ id }) => id)).not.toContain("legend-only-if-needed")
    const poster = checklistOf("rag-pipeline", all, "poster").map(({ id }) => id)
    expect(poster).not.toContain("legend-only-if-needed")
    expect(poster).toContain("legend-unboxed")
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

  const withLabelRule = (id: string, change: (rule: Rule) => Rule) => {
    const all = cards()
    const label = all.get("label")!
    return new Map(all).set("label", {
      ...label,
      rules: label.rules.map((rule) => (rule.id === id ? change(rule) : rule)),
    })
  }

  it("changes the checklist digest when only a rule's source changes", () => {
    const changed = withLabelRule("label-contrast", (rule) => ({
      ...rule,
      source: { ...rule.source, section: "Changed source section" },
    }))
    expect(sheetOf("column", changed).checklist).not.toBe(sheetOf("column").checklist)
  })

  it.each([
    ["variant scope", (rule: Rule): Rule => ({ ...rule, variants: ["row"] })],
    ["part scope", (rule: Rule): Rule => ({ ...rule, scope: ["statistical-chart", "ibcs"] })],
  ])("keeps the checklist digest when a %s change leaves the sheet asking the same rules", (_kind, change) => {
    const changed = withLabelRule("label-contrast", change)
    const old = sheetOf("column")
    const updated = sheetOf("column", changed)
    expect(updated.rules.map(({ id }) => id)).toEqual(old.rules.map(({ id }) => id))
    expect(updated.checklist).toBe(old.checklist)
  })

  it("changes the checklist digest when a scope change adds a rule to the sheet", () => {
    const changed = withLabelRule("label-sans-serif", (rule) => ({ ...rule, scope: ["statistical-chart"] }))
    const old = sheetOf("column")
    const updated = sheetOf("column", changed)
    expect(old.rules.map(({ id }) => id)).not.toContain("label-sans-serif")
    expect(updated.rules.map(({ id }) => id)).toContain("label-sans-serif")
    expect(updated.checklist).not.toBe(old.checklist)
  })
})

describe("a block's definition", () => {
  const definitionWith = (code: Partial<typeof ownCode>, block = "statement") =>
    digest(drawingsOf(block, { ...ownCode, ...code }))

  it("changes when Doom lays the same tree out differently", () => {
    const halfRoom: typeof doom.measureWith = (widths) => {
      const measure = doom.measureWith(widths)
      return (text, theme, width, fit) => measure(text, theme, width === null ? null : width / 2, fit)
    }
    expect(definitionWith({ doom: { ...doom, measureWith: halfRoom } })).not.toBe(sheetOf("statement").definition)
  })

  it("changes when a style paints the same tree's words in another colour", () => {
    const inked = ownCode.styles.map(({ id, theme }) => ({
      id,
      theme: { ...theme, colors: { ...theme.colors, text: theme.colors.accent1 } },
    }))
    expect(definitionWith({ styles: inked })).not.toBe(sheetOf("statement").definition)
  })

  it("keeps its definition when its repeated rows take other layer names", () => {
    const renamed = (node: doom.TreeNode): doom.TreeNode => ({
      ...node,
      name: `renamed ${node.name ?? ""}`,
      ...(node.children === undefined ? {} : { children: node.children.map(renamed) }),
    })
    const block: typeof ownCode.block = (name, raw, deck) => renamed(ownCode.block(name, raw, deck))
    expect(definitionWith({ block }, "table")).toBe(sheetOf("table").definition)
  })

  it("is the definition on the block's sheet, drawn by the code it is given", () => {
    expect(definitionWith({})).toBe(sheetOf("statement").definition)
    const kpiInstead: typeof ownCode.block = (_name, raw, deck) => ownCode.block("kpi", raw, deck)
    expect(definitionWith({ block: kpiInstead })).toBe(sheetOf("kpi").definition)
  })
})

it("draws each declared pie variant on its own sheet and keeps the donut as the default", () => {
  const sheets = sheetsOf("pie")
  expect(sheets.map(({ variant }) => variant)).toEqual(["donut", "pie"])
  expect(sheets[0]?.props).toMatchObject({ source: expect.stringContaining("Titanic table") })
  expect(sheets[1]?.props).toEqual({ ...sampleOf("pie", "pie"), variant: "pie" })
  expect(sheets[0]?.definition).toBe(sheetOf("pie").definition)
  expect(sheets[1]?.definition).not.toBe(sheets[0]?.definition)
})

it("keeps the checklist digest when a rule gains a variant tag but stays on the sheet", () => {
  const all = new Map(cards())
  const bar = all.get("bar")!
  const before = sheetOf("bar", all).checklist
  all.set("bar", { ...bar, rules: bar.rules.map((rule) => ({ ...rule, variants: ["grouped"] })) })
  const after = sheetOf("bar", all)
  expect(after.rules.find(({ card }) => card === "bar")?.variants).toEqual(["grouped"])
  expect(after.checklist).toBe(before)
})

it("shows a ranked set of complaints on the numbered list sheet", () => {
  expect(sheetOf("list").props).toEqual({})
  expect(sheetOf("list", undefined, undefined, "number").props).toMatchObject({
    heading: "Top complaints by share of customer interviews",
    marker: "number",
    items: [
      "Unclear delivery dates (42%)",
      "Slow postal returns (35%)",
      "Different prices in the app (28%)",
      "Hard-to-find loyalty points (21%)",
      "Late replies from live chat (14%)",
    ],
  })
})

it("requires the unordered list rule on the bullet sheet and numbering on the numbered sheet", () => {
  const [bullet, number] = sheetsOf("list")
  expect(bullet?.variant).toBe("bullet")
  expect(bullet?.defaultSample).toBe(true)
  expect(number?.variant).toBe("number")
  expect(bullet?.rules.find(({ id }) => id === "list-item-unordered")?.variants).toEqual(["list/bullet"])
  expect(number?.rules.find(({ id }) => id === "list-item-numbering")?.variants).toContain("list/number")
})

describe("a checklist and the conditions on its rules", () => {
  const current = sheetOf("budget-table")
  const strip = (rules: typeof current.rules) =>
    rules.map(({ when: _when, variants: _variants, scope: _scope, ...rule }) => rule)

  it("binds verdicts to the questions, not to the conditions and scopes that decide when they apply", () => {
    expect(current.rules.some(({ when }) => when !== undefined)).toBe(true)
    expect(current.checklist).toBe(digest(strip(current.rules)))
  })

  it("binds verdicts to the questions a sheet asks, not to the other variants a rule leaves out", () => {
    const single = sheetOf("column", undefined, undefined, "single")
    const gap = single.rules.find(({ id }) => id === "column-gap")
    expect(gap?.exceptVariants).toHaveProperty("grouped")
    expect(single.checklist).toBe(digest(strip(single.rules).map(({ exceptVariants: _except, ...rule }) => rule)))
  })

  it("still records a folder frozen under other condition wording", () => {
    const frozenRules = current.rules.map((rule) =>
      rule.when === undefined ? rule : { ...rule, when: `${rule.when} shown` },
    )
    expect(acceptsFrozenChecklist({ ...current, rules: frozenRules, checklist: digest(frozenRules) }, current)).toBe(
      true,
    )
    expect(
      acceptsFrozenChecklist({ ...current, rules: strip(current.rules), checklist: current.checklist }, current),
    ).toBe(true)
  })

  it("refuses one whose rule wording changed", () => {
    const reworded = strip(current.rules).map((rule, at) =>
      at === 0 ? { ...rule, rule: `${rule.rule} Exactly?` } : rule,
    )
    expect(acceptsFrozenChecklist({ ...current, rules: reworded, checklist: digest(reworded) }, current)).toBe(false)
  })
})

describe("a block's list marker kind", () => {
  it("declares keyed markers on the quiz question and the references, each with a reason and a source", () => {
    for (const name of ["quiz-question", "references"]) {
      const { itemOrder } = sheetOf(name)
      expect(itemOrder?.kind).toBe("keyed")
      expect(itemOrder?.reason).toMatch(/\w/)
      expect(cards().get(name)?.itemOrder?.source.section).toMatch(/\w/)
    }
  })

  it("refuses an unknown kind, a missing reason or an unread source", () => {
    const itemOrder = {
      kind: "keyed",
      reason: "Letters name each answer choice.",
      source: { id: "READ", section: "1" },
    }
    expect(refused({ ...good, itemOrder })).not.toThrow()
    expect(refused({ ...good, itemOrder: { ...itemOrder, kind: "lettered" } })).toThrow(CardError)
    expect(refused({ ...good, itemOrder: { ...itemOrder, reason: " " } })).toThrow(CardError)
    expect(refused({ ...good, itemOrder: { ...itemOrder, source: { id: "LOST", section: "1" } } })).toThrow(CardError)
  })
})

describe("a block's label context", () => {
  it("shows how the press mentions attribution labels relate to the headline", () => {
    expect(sheetOf("press-mentions")).toHaveProperty(
      "labelContext",
      "Each bold name is the attribution label for the outlet that published the quote beside it. The slide headline calls these publications “outlets.”",
    )
  })

  it("requires label context to have text and a read source with a section", () => {
    const labelContext = { text: "Each caption names a milestone.", source: { id: "READ", section: "1" } }
    expect(refused({ ...good, labelContext })).not.toThrow()
    expect(refused({ ...good, kind: "part", labelContext })).toThrow(CardError)
    expect(refused({ ...good, labelContext: { ...labelContext, text: " " } })).toThrow(CardError)
    expect(refused({ ...good, labelContext: { ...labelContext, source: { id: "LOST", section: "1" } } })).toThrow(
      CardError,
    )
    expect(refused({ ...good, labelContext: { ...labelContext, source: { id: "READ", section: " " } } })).toThrow(
      CardError,
    )
  })
})
