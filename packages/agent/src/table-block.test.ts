import { readDeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { formats, styles } from "@airdesign/taste"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const estimate = doom.measureWith({})
type Answer = Record<string, any>

function agent(size = formats[0]!.size) {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: testTheme, size, slides: [{ name: "Title", children: [] }] }).doom,
  )
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const call = async (name: string, args: unknown, once?: string) => {
    session.once = once ?? `call${String((calls += 1))}`
    const result = await callTool(`airdesign_${name}`, args, session, host)
    return { ...result, fields: result.fields as Answer }
  }
  const made = async (options = {}) => {
    const { ok, fields } = await call("execute", { script: `createDeck(${JSON.stringify(options)})` })
    expect(ok, JSON.stringify(fields)).toBe(true)
    return fields as { deck: string; slides: string[] }
  }
  return { call, made, decks, fold: (deck: string) => decks.decks.get(deck as never)! }
}

const place = (slide: string, props: object) =>
  `insert({ kind: "block", block: "table", parent: "${slide}", box: { x: 120, y: 280 }, ...${JSON.stringify(props)} })`

const tables: Readonly<Record<string, object>> = {
  "three rows and a total": {
    rows: [
      ["Region", "Stores", "Sales, $M"],
      ["North", "212", "940.0"],
      ["South", "130", "377.5"],
      ["West", "18", "12.0"],
      ["Total", "360", "1,329.5"],
    ],
    focus: "South",
  },
  "ten rows": {
    rows: [
      ["Market", "Stores", "Sales, $M", "Growth, %"],
      ...["France", "Germany", "Spain", "Italy", "Poland", "Sweden", "Norway", "Denmark", "Finland"].map((name, at) => [
        name,
        String(90 - at * 7),
        (120 - at * 9.5).toFixed(1),
        String(12 - at),
      ]),
      ["Total", "558", "738.0", "7"],
    ],
    focus: "Poland",
  },
  "long labels and a missing value": {
    rows: [
      ["Segment", "FY25, $M", "FY26, $M"],
      ["Large enterprise accounts in the Nordics", "15.8", "18.6"],
      ["Small and medium business", "7.6", ""],
      ["Public sector and education", "2.4", "2.9"],
    ],
    focus: "FY26, $M",
  },
}

const treeOf = (fold: doom.Doom, root: doom.NodeId): Readonly<Record<string, unknown>> => {
  const { id: _id, rev: _rev, parent: _parent, ...props } = fold.nodes.get(root)! as doom.Node & { parent?: unknown }
  return { ...props, children: doom.childrenOf(fold, root).map(({ id }) => treeOf(fold, id)) }
}

describe("an agent places a table block", () => {
  for (const [name, props] of Object.entries(tables))
    for (const { id: style } of styles)
      it(`draws ${name} in ${style} with no problems`, async () => {
        const by = agent()
        const { deck, slides } = await by.made({ style })
        const answer = await by.call("execute", { deck, script: place(slides[0]!, props) })
        expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
        expect(answer.fields.problems).toEqual([])
      })

  for (const { name: format, size } of formats)
    for (const { id: style } of styles)
      it(`rebuilds to the freshly placed table in ${style} / ${format}`, async () => {
        const by = agent(size)
        const { deck, slides } = await by.made({ format, style })
        const placed = await by.call("execute", { deck, script: place(slides[0]!, {}) })
        expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
        const props = tables["three rows and a total"]!
        const answer = await by.call("execute", {
          deck,
          script: `
            const rebuilt = "${placed.fields.result}"
            update({ target: rebuilt, props: ${JSON.stringify(props)} })
            const fresh = insert({ kind: "block", block: "table", parent: "${slides[0]}", box: { x: 120, y: 700 }, ...${JSON.stringify(props)} })
            ;[rebuilt, fresh]
          `,
        })
        expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
        const [rebuilt, fresh] = answer.fields.result
        const fold = by.fold(deck)
        expect(treeOf(fold, fresh)).toEqual({
          ...treeOf(fold, rebuilt),
          box: { ...doom.propOf(fold.nodes.get(rebuilt), "box"), y: 700 },
        })
      })

  it("keeps a hand-edited cell while the rows change, and reads the rows back from origin", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `
        const table = ${place(slides[0]!, {})}
        const enterprise = get({ target: table }).children[1]
        const growth = get({ target: enterprise }).children[3]
        update({ target: growth, text: "18.2" })
        update({ target: table, props: { focus: "Enterprise" } })
        ;[growth, get({ target: enterprise }).children[2], get({ target: table }).origin]
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const [growth, figure, origin] = answer.fields.result
    const textOf = (id: string) => doom.propOf(by.fold(deck).nodes.get(id as doom.NodeId), "text")
    expect(textOf(growth)?.chars).toBe("18.2")
    expect(textOf(figure)).toMatchObject({ chars: "37", spans: [{ color: { var: "accent1" } }] })
    expect(origin).toMatchObject({ block: "table", props: { focus: "Enterprise" } })
  })

  it("tells the agent which hand-edited layers the rebuild removed, even on a retry", async () => {
    const by = agent()
    const {
      deck,
      slides: [slide],
    } = await by.made()
    const table = await by.call("execute", {
      deck,
      script: `insert({ parent: ${JSON.stringify(slide)}, kind: "block", block: "table", rows: [["Region","Stores"],["North","11"],["East","22"]] })`,
    })
    expect(table.ok, JSON.stringify(table.fields)).toBe(true)
    const before = by.fold(deck)
    const cell = [...before.nodes.values()].find((node) => doom.propOf(node, "text")?.chars === "11")!
    const read = readDeckId(deck)
    if (!read.ok) throw new Error(JSON.stringify(read))
    expect(
      await by.decks.edit(read.deck, {
        once: "hide-north-stores",
        author: { kind: "person", id: "quan" },
        writes: [
          { node: cell.id, prop: "hidden", value: true },
          { node: cell.id, prop: "hand.hidden" as never, value: true },
        ],
      }),
    ).toMatchObject({ ok: true })
    const args = {
      deck,
      script: `update({ target: ${JSON.stringify(table.fields.result)}, props: { rows: [["Region","Stores"],["East","22"]] } })`,
    }
    const first = await by.call("execute", args, "drop-north")
    expect(first.ok, JSON.stringify(first.fields)).toBe(true)
    const finding = expect.objectContaining({ code: "block-edits-dropped", layers: [cell.id] })
    expect(first.fields.problems).toContainEqual(finding)
    const retried = await by.call("execute", args, "drop-north")
    expect(retried.fields.rev).toBe(first.fields.rev)
    expect(retried.fields.problems).toContainEqual(finding)
  })

  it("refuses rows that do not fit and names what to do", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const rows = [["Region", "Sales"], ...Array.from({ length: 20 }, (_, at) => [`Region ${String(at + 1)}`, "4.2"])]
    const answer = await by.call("execute", { deck, script: place(slides[0]!, { rows }) })
    expect(answer.ok).toBe(false)
    expect(answer.fields).toMatchObject({ verb: "insert", field: "box" })
    expect(answer.fields.note).toMatch(
      /table: at \d+ px wide this needs \d+ px of height and a slide's body holds 680 px/,
    )
  })

  it("draws a plan table, and lists both tables in the kit with their properties on demand", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const plan = await by.call("execute", {
      deck,
      script: `insert({ kind: "block", block: "plan-table", parent: "${slides[0]}", box: { x: 120, y: 280 } })`,
    })
    expect(plan.ok, JSON.stringify(plan.fields)).toBe(true)
    expect(plan.fields.problems).toEqual([])
    const prove = await by.call("read_skill", { name: "kit/prove" })
    const planNeed = await by.call("read_skill", { name: "kit/plan" })
    expect(prove.fields.text).toContain("`table`")
    expect(planNeed.fields.text).toContain("`plan-table`")
    const table = await by.call("read_skill", { name: "kit/table" })
    for (const name of ["rows", "widths", "focus"]) expect(table.fields.text).toContain(`\`${name}\``)
  })
})
