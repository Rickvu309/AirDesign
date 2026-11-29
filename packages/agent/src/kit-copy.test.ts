import * as doom from "@airdesign/doom"
import { blocks, formats, guide, guides, piece, pieces, style, styles, variablesOf } from "@airdesign/taste"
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
  const geometry = doom.propOf(node, "geometry")
  const joined = (end: doom.End) =>
    "node" in end ? { ...end, node: doom.propOf(fold.nodes.get(end.node), "name") ?? end.node } : end
  return {
    ...props,
    ...(geometry?.kind === "line"
      ? { geometry: { ...geometry, start: joined(geometry.start), end: joined(geometry.end) } }
      : {}),
    children: doom.childrenOf(fold, root).map(({ id }) => treeOf(fold, id)),
  }
}

const changed: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  kpi: { value: "53%", label: "Operating margin", reference: "vs 48% target" },
  bar: {
    rows: [
      ["Nordics", 120],
      ["Benelux", -40],
      ["Iberia", 0],
      ["Baltics", null],
    ],
    focus: "Benelux",
    suffix: "%",
  },
  column: {
    rows: [
      ["2024", 12.5],
      ["2025", -8],
      ["2026E", 20],
    ],
    focus: "2026E",
    order: "ranked",
    title: "",
  },
  statement: { kicker: "", statement: "Close the Leeds plant by June", support: "Saves $3.1M a year" },
  comparison: {
    options: [
      { heading: "Lease", points: "No capital outlay\nHigher cost after year four" },
      { heading: "Buy", points: "$2.4M up front\nAsset on our books" },
      { heading: "Wait a year", points: "Prices may fall\nCapacity short in Q3" },
    ],
    focus: "Buy",
  },
  "share-box": { share: 0.6, label: "Online: **60%**, $1.2B", whole: "Total sales: $2B" },
  "two-by-two": {
    yAxis: "Impact",
    xAxis: "Ease",
    quadrants: [
      { action: "Plan", members: "New pricing" },
      { action: "Do now", members: "Self checkout\nLocal ranges" },
      { action: "Drop", members: "Loyalty app" },
      { action: "Batch", members: "Shelf labels" },
    ],
    focus: "Do now",
  },
  "driver-equation": {
    drivers: [
      { name: "Users", note: "2.1M a month" },
      { name: "Revenue per user", note: "$4.10, up 8%" },
    ],
    result: "Revenue",
    resultNote: "$8.6M a month",
    focus: "",
  },
  "process-flow": {
    steps: [
      { name: "Take the order", how: "One queue for every channel" },
      { name: "Pick and pack", how: "Warehouse team, within two hours" },
      { name: "Check the parcel", how: "Weight and label scan" },
      { name: "Hand to carrier", how: "Two carriers, one pickup a day" },
      { name: "Deliver", how: "Next day for 94% of parcels" },
    ],
    focus: "Check the parcel",
  },
  "issue-tree": {
    question: "Why did repeat orders fall in Q3?",
    branches: [
      {
        text: "Fewer customers came back",
        children: [
          { text: "The loyalty email stopped in July", status: "proven" },
          { text: "A rival opened two stores nearby", status: "open" },
        ],
      },
      {
        text: "Customers came back but bought less",
        children: [
          { text: "Prices rose 6% in June", status: "disproven" },
          { text: "Two best sellers were out of stock", status: "proven" },
        ],
      },
    ],
  },
  timeline: {
    steps: [
      { date: "May", label: "Sign the lease", note: "Two sites" },
      { date: "July", label: "Fit out", note: "Eight weeks" },
      { date: "September", label: "Open", note: "Both sites" },
    ],
    focus: "Open",
  },
}

const tooNarrowAtHalf: ReadonlySet<string> = new Set(["issue-tree standard"])

describe("insert and update a block", () => {
  for (const { name: format, size } of formats)
    for (const { id: style } of styles)
      it(`rebuilds every block to the same block placed fresh in ${style} / ${format}`, async () => {
        const by = agent(size)
        const { deck, slides } = await by.made({ format, style })
        for (const { name: block } of blocks()) {
          const props = changed[block] ?? {}
          const placed = await by.call("execute", {
            deck,
            script: `insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: { x: 120, y: 120 } })`,
          })
          expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
          const answer = await by.call("execute", {
            deck,
            script: `
              const props = ${JSON.stringify(props)}
              const rebuilt = "${placed.fields.result}"
              update({ target: rebuilt, props })
              const fresh = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: { x: 120, y: 480 }, ...props })
              ;[rebuilt, fresh, get({ target: rebuilt }).origin]
            `,
          })
          expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
          const [rebuilt, fresh, origin] = answer.fields.result
          expect(origin).toMatchObject({ block, props })
          const fold = by.fold(deck)
          expect(treeOf(fold, fresh), block).toEqual({
            ...treeOf(fold, rebuilt),
            box: { ...doom.propOf(fold.nodes.get(rebuilt), "box"), y: 480 },
          })
          await by.call("execute", { deck, script: `remove({ targets: ["${rebuilt}", "${fresh}"] })` })
        }
      })

  for (const { name: format, size } of formats)
    for (const { id: style } of styles)
      it(`draws every block with no problems at its own box, half as wide and half again as tall in ${style} / ${format}`, async () => {
        const by = agent(size)
        const { deck, slides } = await by.made({ format, style })
        for (const { name: block } of blocks()) {
          const answer = await by.call("execute", {
            deck,
            script: `
              const v = variables({})
              const at = { x: v["layout.margin.side"], y: 0 }
              const own = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: at })
              const { w, h } = get({ target: own }).box
              const sizes = [{ ...at, w, h }, { ...at, w: w / 2, h }, { ...at, w, h: h * 1.5 }]
              remove({ target: own })
              sizes.map((box) => {
                const placed = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box })
                const { problems } = get({ target: placed })
                remove({ target: placed })
                return problems
              })
            `,
          })
          expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
          const [own, half, tall] = answer.fields.result
          expect(
            [own, tooNarrowAtHalf.has(block) || tooNarrowAtHalf.has(`${block} ${format}`) ? [] : half, tall],
            `${block} in ${style}`,
          ).toEqual([[], [], []])
        }
      })

  it.each([
    { block: "driver-equation", w: 840, form: "result below", own: "layout.region.body.w" },
    { block: "two-by-two", w: 380, form: "compact", own: "layout.region.matrix.w" },
  ])(
    "draws a $block placed $w wide as $form, and fits it to its own width when its props update",
    async ({ block, w, form, own }) => {
      const by = agent()
      const { deck, slides } = await by.made()
      const answer = await by.call("execute", {
        deck,
        script: `
        const wide = { x: 120, y: 120, w: variables({})["${own}"] }
        const placed = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: { ...wide, w: ${String(w)} } })
        const narrow = get({ target: placed }).origin
        update({ target: placed, box: { w: wide.w } })
        update({ target: placed, props: {} })
        const { problems } = get({ target: placed })
        remove({ target: placed })
        const fresh = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: wide })
        ;[narrow, placed, fresh, problems]
      `,
      })
      expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
      const [narrow, placed, fresh, problems] = answer.fields.result
      expect(narrow).toMatchObject({ block, form })
      const fold = by.fold(deck)
      expect(treeOf(fold, placed)).toEqual(treeOf(fold, fresh))
      expect(problems).toEqual([])
    },
  )

  it("fills the share box's bar to its share of the width, live on a resize", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `
        const box = insert({ kind: "block", block: "share-box", parent: "${slides[0]}", box: { x: 120, y: 120 } })
        const widths = () => get({ target: box }).nodes.filter((node) => node.kind === "shape" && node.fill).map((node) => node.box.w)
        const before = widths()
        update({ target: box, box: { w: 800 } })
        ;[before, widths()]
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.result).toEqual([
      [420, 1260],
      [200, 600],
    ])
  })

  it("lays out a third option of a comparison at the width of the other two", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `
        const pair = insert({ kind: "block", block: "comparison", parent: "${slides[0]}", box: { x: 120, y: 320 }, ...${JSON.stringify(changed.comparison)} })
        get({ target: pair }).children.map((column) => get({ target: column }).box.w)
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.result.map(Math.round)).toEqual([496, 496, 496])
    expect(answer.fields.problems).toEqual([])
  })

  it("refuses a focus that names no option, naming the property", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `insert({ kind: "block", block: "comparison", parent: "${slides[0]}", focus: "Rent" })`,
    })
    expect(answer.ok).toBe(false)
    expect(answer.fields).toMatchObject({ field: "focus", note: expect.stringContaining('"Build"') })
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

  it("points a former kit copy to insert and reads the block properties on demand", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `copy({ from: "kit/kpi", parent: "${slides[0]}" })`,
    })
    expect(answer.ok).toBe(false)
    expect(answer.fields.note).toContain('insert({ kind: "block", block: "kpi"')
    const kit = await by.call("read_skill", { name: "kit" })
    expect(kit.fields.text).toContain("- `kpi` (sequence)")
    expect(kit.fields.text).not.toContain("`reference`")
    expect(answer.fields.note).toContain('airdesign_read_skill({ name: "kit/kpi" })')
    const detail = await by.call("read_skill", { name: "kit/kpi" })
    expect(detail.ok).toBe(true)
    for (const name of ["value", "label", "reference", "emphasis"]) expect(detail.fields.text).toContain(`\`${name}\``)
    expect(detail.fields.text).toContain('Default `"41%"`')
    expect(detail.fields.text).toContain("Minimum box")
  })
})
