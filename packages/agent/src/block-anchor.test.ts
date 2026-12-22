import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

function agent() {
  const host = {
    ...memoryDecks(() => doom.doomFromTree({ theme: style("house")!.theme, slides: [{ children: [] }] }).doom),
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  }
  let calls = 0
  const session: Session = { agent: "anchor", mint: () => `anchor-${String(++calls)}` }
  const execute = (script: string, deck?: unknown) => {
    session.once = `call-${String(++calls)}`
    return callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host)
  }
  return { execute, saved: () => [...host.decks.values()][0]! }
}

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const strip = `block: "stat-strip", figures: [{ figure: "18 h", label: "End to end, for one batch" }, { figure: "2,400 L", label: "Liquid per batch" }, { figure: "92%", label: "Yield" }]`
const flow = `block: "process-flow", steps: [{ name: "Roast", how: "14 minutes at 220 C" }, { name: "Cool", how: "Beans cool before they are ground" }, { name: "Grind", how: "1,000 microns" }], focus: "Roast"`
const advice = `block: "recommendation", statement: "Move two engineers to onboarding for Q4 and Q1", reasons: ["38% of exits never finished setup", "Churn rose from 2.1% to 2.9%"]`
const tall = `, box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: 300 }`
const titled = `insert({ parent: s, kind: "text", textStyle: "title", text: "A batch takes 18 hours and yields about 9,600 cans" })\n`

async function placed(block: string, { title = true, box = "", above = "" } = {}) {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
  const answer = await by.execute(
    `const v = variables({})
const s = insert({ kind: "slide" })
${title ? titled : ""}${above}const b = insert({ kind: "block", parent: s, ${block}${box === "" ? "" : `, box: ${box}`} })
;({ s, b, floor: v["layout.region.source.y"] - v["gap.group"], body: { y: v["layout.region.body.y"], h: v["layout.region.body.h"] }, problems: (({ findings: f, advisories: a = [] }) => [...f, ...a])(findings({ target: s })) })`,
    deck,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { s, b, body, floor, problems } = answer.fields.result as {
    s: doom.NodeId
    b: doom.NodeId
    floor: number
    body: { y: number; h: number }
    problems: readonly { code: string; note: string }[]
  }
  const fold = by.saved()
  const root = doom.resolveSlide(fold, s, doom.measureWith({})).find((layer) => layer.id === b)!
  const boxes: readonly Box[] = root.children.map(({ box }) => box)
  const top = root.box.y + Math.min(...boxes.map(({ y }) => y))
  const end = root.box.y + Math.max(...boxes.map(({ y, h }) => y + h))
  return { frame: root.box, ink: { top, end }, body, floor, problems }
}

describe("a block that cannot fill the body", () => {
  it.each([
    ["stat-strip", strip],
    ["process-flow", flow],
    ["recommendation", advice],
  ])("%s placed with no box under a title sits at the top of the body", async (_name, block) => {
    const { frame, ink, body } = await placed(block)
    expect(frame.y).toBe(body.y)
    expect(ink.top - body.y).toBeLessThan(60)
    expect(frame.y + frame.h).toBeLessThan(body.y + body.h)
  })

  it("placed by its top sits at that top, its frame no taller than what it draws", async () => {
    const { frame, ink } = await placed(strip, {
      box: `{ x: v["layout.margin.side"], y: 320, w: v["layout.region.body.w"] }`,
    })
    expect(frame.y).toBe(320)
    expect(ink.top - 320).toBeLessThan(60)
    expect(frame.y + frame.h - ink.end).toBeLessThan(60)
  })

  it("names the band left under it, with a fix that is not to stretch it back over the body", async () => {
    const { problems } = await placed(strip)
    const band = problems.find(({ code }) => code === "empty-band")
    expect(band?.note).toMatch(/insert a second exhibit with that box/)
    expect(band?.note).toMatch(/something the slide does not show yet, not the same figures again/)
  })

  it("is cleared by following its fix: the box it names, given to a second exhibit", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
    const first = await by.execute(
      `const s = insert({ kind: "slide" })\n${titled}insert({ kind: "block", parent: s, ${strip} })\n;({ s, problems: (({ findings: f, advisories: a = [] }) => [...f, ...a])(findings({ target: s })) })`,
      deck,
    )
    const { s, problems } = first.fields.result as { s: string; problems: readonly { code: string; note: string }[] }
    const note = problems.find(({ code }) => code === "empty-band")!.note
    const box = note.match(/\{ x: \d+, y: \d+, w: \d+, h: \d+ \}/)![0]
    const second = await by.execute(
      `insert({ kind: "block", block: "column", parent: "${s}", box: ${box} })\n;(({ findings: f, advisories: a = [] }) => [...f, ...a])(findings({ target: "${s}" })).map(({ code }) => code)`,
      deck,
    )
    expect(second.fields.result).toEqual([])
  })

  it("keeps to the top under a data change, drawn as a fresh placement would be", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
    const rows = `[["London", 412], ["Paris", 196], ["Berlin", 174]]`
    const answer = await by.execute(
      `const make = () => { const s = insert({ kind: "slide" })\n${titled}return s }
const a = make()
const old = insert({ kind: "block", block: "ranked-list", parent: a })
update({ target: old, props: { rows: ${rows} } })
const b = make()
const fresh = insert({ kind: "block", block: "ranked-list", parent: b, rows: ${rows} })
;({ old: get({ target: old }).box, fresh: get({ target: fresh }).box })`,
      deck,
    )
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const { old, fresh } = answer.fields.result as { old: Box; fresh: Box }
    expect(old).toEqual(fresh)
  })

  it.each([
    ["the whole body, as a block saved centred before anchoring", 'h: v["layout.region.body.h"]'],
    ["a height the agent chose", "h: 400"],
  ])("given %s, stays where it is drawn through a data change", async (_name, height) => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
    const answer = await by.execute(
      `const v = variables({})
const s = insert({ kind: "slide" })
${titled}const b = insert({ kind: "block", parent: s, ${strip}, box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], ${height} } })
;({ s, b, box: get({ target: b }).box })`,
      deck,
    )
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const { s, b, box } = answer.fields.result as { s: doom.NodeId; b: doom.NodeId; box: Box }
    const inkTop = () => {
      const root = doom.resolveSlide(by.saved(), s, doom.measureWith({})).find((layer) => layer.id === b)!
      return root.box.y + Math.min(...root.children.map(({ box: { y } }) => y))
    }
    const before = inkTop()
    const changed = await by.execute(
      `update({ target: "${b}", props: { figures: [{ figure: "19 h", label: "End to end, for one batch" }, { figure: "2,400 L", label: "Liquid per batch" }, { figure: "92%", label: "Yield" }] } })\n;get({ target: "${b}" }).box`,
      deck,
    )
    expect(changed.fields.result).toEqual(box)
    expect(Math.abs(inkTop() - before)).toBeLessThan(2)
  })

  it.each([
    ["process-flow", flow, ""],
    ["stat-strip", strip, ""],
    ["pros-and-cons", 'block: "pros-and-cons"', tall],
    ["the-ask", 'block: "the-ask"', tall],
  ])("%s: following the fix it gives clears the band and leaves it under the title", async (_name, block, box) => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
    const first = await by.execute(
      `const s = insert({ kind: "slide" })\n${titled}const b = insert({ kind: "block", parent: s, ${block}${box} })\n;({ s, b, problems: (({ findings: f, advisories: a = [] }) => [...f, ...a])(findings({ target: s })) })`.replace(
        "const s =",
        "const v = variables({})\nconst s =",
      ),
      deck,
    )
    expect(first.ok, JSON.stringify(first.fields)).toBe(true)
    const { s, b, problems } = first.fields.result as {
      s: string
      b: string
      problems: readonly { code: string; note: string }[]
    }
    const note = problems.find(({ code }) => code === "empty-band")?.note
    if (note === undefined) return
    const grow = note.match(/to (\{ x: \d+, y: \d+, w: \d+, h: \d+ \})/)?.[1]
    const band = note.match(/\{ x: \d+, y: \d+, w: \d+, h: \d+ \}/)![0]
    const fix =
      grow === undefined
        ? `insert({ kind: "block", block: "column", parent: "${s}", box: ${band} })`
        : `update({ target: "${b}", box: ${grow} })`
    const second = await by.execute(
      `${fix}\n;(({ findings: f, advisories: a = [] }) => [...f, ...a])(findings({ target: "${s}" })).map(({ code }) => code)`,
      deck,
    )
    expect(second.fields.result, note).toEqual([])
    const fold = by.saved()
    const root = doom.resolveSlide(fold, s as doom.NodeId, doom.measureWith({})).find((layer) => layer.id === b)!
    const top = root.box.y + Math.min(...root.children.map(({ box }) => box.y))
    expect(top - 280, note).toBeLessThan(60)
  })

  it("on a slide with no title, such as a closing statement, still centres in the body", async () => {
    const { ink, body } = await placed(advice, { title: false })
    const above = ink.top - body.y
    const below = body.y + body.h - ink.end
    expect(above).toBeGreaterThan(150)
    expect(below).toBeGreaterThan(150)
  })

  it.each([
    ["a tag in the corner", "caption", "{ x: 1600, y: 40, w: 200, h: 32 }"],
    ["a cover title", "display", "{ x: 120, y: 120, w: 1680, h: 100 }"],
  ])("on a slide whose only layer above is %s, not a title, still centres in the body", async (_name, look, at) => {
    const { ink, body } = await placed(strip, {
      title: false,
      above: `insert({ parent: s, kind: "text", textStyle: "${look}", text: "Confidential", box: ${at} })\n`,
    })
    expect(ink.top - body.y).toBeGreaterThan(150)
    expect(body.y + body.h - ink.end).toBeGreaterThan(150)
  })

  it("given the whole body and drawing in its top part, is named by what it draws, not its box", async () => {
    const { frame, ink, body, problems } = await placed('block: "flowchart"', {
      box: `{ x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }`,
    })
    expect(frame.h).toBe(body.h)
    expect(body.y + body.h - ink.end).toBeGreaterThan(200)
    const band = problems.find(({ code }) => code === "empty-band")
    expect(band?.note).toMatch(/insert a second exhibit with that box/)
  })

  it("given a whole box, keeps filling it as before", async () => {
    const { frame, body } = await placed(strip, {
      box: `{ x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }`,
    })
    expect(frame.h).toBe(body.h)
  })
})

describe("service blueprint placement", () => {
  const blueprint = 'block: "service-blueprint"'
  it("uses the slide margins and leaves room for the actual title and a source", async () => {
    const bare = await placed(blueprint, { title: false })
    const titled = await placed(blueprint + ', title: ""')
    const long = await placed(blueprint + ', title: ""', {
      title: false,
      above:
        'insert({ parent: s, kind: "text", textStyle: "title", text: "The customer waits three days for news while the returns team tests the kettle" })\n',
    })
    expect(bare.frame.y).toBeLessThan(titled.frame.y)
    expect(titled.frame.y).toBeLessThan(long.frame.y)
    expect(long.frame.y).toBeLessThan(long.body.y)
    for (const { frame, ink, problems } of [bare, titled, long]) {
      expect(problems).toEqual([])
      expect(frame.y + frame.h).toBe(Math.min(bare.floor, 1080 - bare.frame.y))
      expect(ink.end).toBeCloseTo(frame.y + frame.h)
    }
  })

  it("keeps a supplied box", async () => {
    const box = { x: 120, y: 250, w: 1680, h: 730 }
    const { frame } = await placed(blueprint, { box: JSON.stringify(box) })
    expect(frame).toMatchObject(box)
  })
})
