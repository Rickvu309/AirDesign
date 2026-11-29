import * as doom from "@airdesign/doom"
import { formats, guide, guides, piece, pieces, style, styles, variablesOf } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { testTheme } from "@airdesign/doom/testing"

const start = (size: doom.Props["size"]) =>
  doom.doomFromTree({ theme: testTheme, size, slides: [{ name: "Title", children: [] }] }).doom
const estimate = doom.measureWith({})
const neutral = variablesOf(style("neutral")!.theme, { w: 1920, h: 1080 })

type Answer = Record<string, any>

function agent(size = formats[0]!.size) {
  const decks = memoryDecks(() => start(size))
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(`airdesign_${name}`, args, session, host)
    return { ...result, fields: result.fields as Answer }
  }
  const made = async (options = {}) => {
    const { ok, fields } = await call("execute", { script: `createDeck(${JSON.stringify(options)})` })
    expect(ok, JSON.stringify(fields)).toBe(true)
    return fields as { deck: string; slides: string[] }
  }
  const fold = (deck: string) => decks.decks.get(deck as never)!
  return { call, made, fold }
}

const flat = (all: readonly doom.Resolved[]): readonly doom.Resolved[] =>
  all.flatMap((each) => [each, ...flat(each.children)])
const firstRun = (painted: readonly doom.Resolved[], id: string) =>
  painted.find((each) => each.id === id)?.text?.lines[0]?.runs[0]

describe("copy from the kit", () => {
  it("copies a piece into decks with two themes, and each copy takes its deck's colours and fonts", async () => {
    for (const styleName of ["midnight", "consulting"] as const) {
      const by = agent()
      const { deck } = await by.made()
      const answer = await by.call("execute", {
        deck,
        script: `
          variables({ style: "${styleName}" })
          const s = insert({ kind: "slide" })
          const [block] = copy({ from: "kit/title-block", parent: s, box: { x: 160, y: 120 } })
          ;({ s, block, lines: get({ target: block }).children })
        `,
      })
      expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
      const { s, block, lines } = answer.fields.result as { s: string; block: string; lines: string[] }
      const fold = by.fold(deck)
      const { colors, fonts } = style(styleName)!.theme
      const painted = flat(doom.resolveSlide(fold, s as doom.NodeId, estimate))
      expect(doom.propOf(fold.nodes.get(block as doom.NodeId), "box")).toMatchObject({ x: 160, y: 120, w: 1680 })
      const [title, subtitle] = [firstRun(painted, lines[0]!), firstRun(painted, lines[1]!)]
      expect(doom.familyOf(title?.font ?? "")).toBe(doom.familyOf(fonts.heading))
      expect(doom.familyOf(subtitle?.font ?? "")).toBe(doom.familyOf(fonts.body))
      expect(title).toMatchObject({ color: colors.text })
      expect(subtitle).toMatchObject({ color: colors.text2 })
    }
  })

  it("lands plain owned layers: editing the copy never touches the piece", async () => {
    const before = structuredClone(piece("title-block", neutral))
    const by = agent()
    const { deck } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `
        const s = insert({ kind: "slide" })
        const [block] = copy({ from: "kit/title-block", parent: s, box: { x: 160, y: 120 } })
        const [title] = get({ target: block }).children
        update({ target: title, text: "Revenue grew 18% on two new markets" })
        ;[block, title]
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const [block, title] = answer.fields.result as [string, string]
    const fold = by.fold(deck)
    for (const id of [block, ...doom.childrenOf(fold, block as doom.NodeId).map((each) => each.id)])
      expect(fold.nodes.get(id as doom.NodeId)).not.toHaveProperty("instance")
    expect(doom.propOf(fold.nodes.get(title as doom.NodeId), "text")?.chars).toBe("Revenue grew 18% on two new markets")
    expect(piece("title-block", neutral)).toEqual(before)
  })

  it("lands a script that copies two pieces and edits one as one edit, and undo_run takes it all back", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const before = by.fold(deck)
    const answer = await by.call("execute", {
      deck,
      script: `
        const s = "${slides[0]}"
        const [top] = copy({ from: "kit/title-block", parent: s, box: { x: 160, y: 120 } })
        const [low] = copy({ from: "kit/title-block", parent: s, box: { x: 160, y: 600, w: 1200 } })
        update({ target: get({ target: low }).children[1], text: "Source: company filings, 2026" })
        ;[top, low]
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.rev).toBe(before.rev + 1)
    const [, low] = answer.fields.result as [string, string]
    expect(doom.propOf(by.fold(deck).nodes.get(low as doom.NodeId), "box")).toMatchObject({ w: 1200 })
    const undone = await by.call("undo_run", { deck, runId: answer.fields.runId })
    expect(undone.ok, JSON.stringify(undone.fields)).toBe(true)
    expect(doom.childrenOf(by.fold(deck), slides[0] as doom.NodeId).map((each) => each.id)).toEqual(
      doom.childrenOf(before, slides[0] as doom.NodeId).map((each) => each.id),
    )
  })

  it("gives a comparison a third column when the agent copies one, and the three share the width", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `
        const [pair] = copy({ from: "kit/comparison", parent: "${slides[0]}", box: { x: 120, y: 320 } })
        copy({ targets: [get({ target: pair }).children[1]] })
        ;({ pair, columns: get({ target: pair }).children.map((column) => get({ target: column }).box) })
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const { columns } = answer.fields.result as { columns: { x: number; w: number }[] }
    expect(columns.map((column) => Math.round(column.w))).toEqual([496, 496, 496])
    expect(answer.fields.problems).toEqual([])
  })

  it("refuses a piece the kit does not hold, and points to the kit's list", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `copy({ from: "kit/no-such-piece", parent: "${slides[0]}" })`,
    })
    expect(answer.ok).toBe(false)
    expect(answer.fields).toMatchObject({ op: 1, verb: "copy", field: "from" })
    expect(answer.fields.note).toContain('airdesign_read_skill({ name: "kit" })')
  })

  it("refuses from together with targets, and parent or box without from", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const both = await by.call("execute", {
      deck,
      script: `copy({ from: "kit/title-block", targets: ["${slides[0]}"], parent: "${slides[0]}" })`,
    })
    expect(both.fields).toMatchObject({ verb: "copy", field: "targets" })
    const placed = await by.call("execute", {
      deck,
      script: `copy({ targets: ["${slides[0]}"], box: { x: 0, y: 0 } })`,
    })
    expect(placed.fields).toMatchObject({ verb: "copy", field: "box" })
  })

  it("lists every piece in the kit guide, with its size", () => {
    expect(guides().map((each) => each.name)).toContain("kit")
    const kit = guide("kit")?.markdown ?? ""
    for (const each of pieces())
      expect(kit).toContain(`\`kit/${each.name}\` (${String(each.size.w)} by ${String(each.size.h)})`)
  })
})

function treeOf(fold: doom.Doom, root: doom.NodeId): Readonly<Record<string, unknown>> {
  const node = fold.nodes.get(root)! as doom.Node & { readonly parent?: unknown }
  const { id: _id, rev: _rev, parent: _parent, ...props } = node
  return { ...props, children: doom.childrenOf(fold, root).map(({ id }) => treeOf(fold, id)) }
}

describe("insert and update a block", () => {
  for (const { name: format, size } of formats)
    for (const { id: style } of styles)
      it(`rebuilds to the freshly placed KPI in ${style} / ${format}`, async () => {
        const by = agent(size)
        const { deck, slides } = await by.made({ format, style })
        const placed = await by.call("execute", {
          deck,
          script: `insert({ kind: "block", block: "kpi", parent: "${slides[0]}", box: { x: 120, y: 120 } })`,
        })
        expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
        expect(doom.deckOf(by.fold(deck)).size).toEqual(size)
        const answer = await by.call("execute", {
          deck,
          script: `
            const parent = "${slides[0]}"
            const props = { value: "53%", label: "Operating margin", reference: "vs 48% target" }
            const rebuilt = "${placed.fields.result}"
            update({ target: rebuilt, props })
            const fresh = insert({ kind: "block", block: "kpi", parent, box: { x: 120, y: 480 }, ...props })
            ;[rebuilt, fresh, get({ target: rebuilt }).origin, get({ target: fresh }).problems]
          `,
        })
        expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
        const [rebuilt, fresh, origin, problems] = answer.fields.result
        expect(origin).toMatchObject({
          block: "kpi",
          props: { value: "53%", label: "Operating margin", reference: "vs 48% target" },
        })
        const fold = by.fold(deck)
        expect(treeOf(fold, fresh)).toEqual({
          ...treeOf(fold, rebuilt),
          box: { ...doom.propOf(fold.nodes.get(rebuilt), "box"), y: 480 },
        })
        expect(problems).toEqual([])
      })

  it("keeps hand-edited number text while updating the label", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `
        const block = insert({ kind: "block", block: "kpi", parent: "${slides[0]}" })
        const [number, label] = get({ target: block }).children
        update({ target: number, text: "45%" })
        update({ target: block, props: { value: "53%", label: "Operating margin" } })
        ;[number, label]
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const [number, label] = answer.fields.result
    expect(doom.propOf(by.fold(deck).nodes.get(number), "text")?.chars).toBe("45%")
    expect(doom.propOf(by.fold(deck).nodes.get(label), "text")?.chars).toBe("Operating margin")
  })

  it("names the invalid property on insert and update", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const place = `insert({ kind: "block", block: "kpi", parent: "${slides[0]}"`
    for (const script of [
      `${place}, value: 53 })`,
      `const target = ${place} }); update({ target, props: { value: 53 } })`,
    ]) {
      const answer = await by.call("execute", { deck, script })
      expect(answer.ok).toBe(false)
      expect(answer.fields).toMatchObject({ field: "value", note: expect.stringContaining("kpi: value must be text") })
    }
  })

  it("points a former kit copy to insert and lists the block properties in the kit skill", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `copy({ from: "kit/kpi", parent: "${slides[0]}" })`,
    })
    expect(answer.ok).toBe(false)
    expect(answer.fields.note).toContain('insert({ kind: "block", block: "kpi"')
    const kit = await by.call("read_skill", { name: "kit" })
    for (const name of ["kpi", "value", "label", "reference", "emphasis"])
      expect(kit.fields.text).toContain(`\`${name}\``)
  })
})
