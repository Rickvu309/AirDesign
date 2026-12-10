import { storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { drawUnit, looks, ownCode, samplesOf, unitDecks, units } from "@airdesign/taste/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { offTheme } from "./testing/suite-art.js"

type Finding = { readonly code: string; readonly node?: string; readonly name?: string; readonly note: string }
type Found = {
  readonly checked: string
  readonly clean: boolean
  readonly findings: readonly Finding[]
  readonly more?: Readonly<Record<string, number>>
  readonly refuses?: { readonly field: string; readonly note: string }
  readonly note?: string
}

const small = "a".repeat(64)
const large = "b".repeat(64)
const pixels: Readonly<Record<string, { readonly width: number; readonly height: number }>> = {
  [small]: { width: 320, height: 240 },
  [large]: { width: 2400, height: 1800 },
}

const themeOf = (id: string) => styles.find((style) => style.id === id)!.theme
const blank =
  (style = "consulting", size?: { readonly w: number; readonly h: number }) =>
  () =>
    doom.doomFromTree({ theme: themeOf(style), ...(size === undefined ? {} : { size }), slides: [{ children: [] }] })
      .doom

function agent(start: () => doom.Doom = blank(), measure?: DeckHost["measure"]) {
  const decks = memoryDecks(start)
  const host: DeckHost = {
    ...decks,
    measure: measure ?? (async () => ({ measure: doom.measureWith({}), missing: new Map() })),
    images: async (_deck, names) =>
      new Map(
        names.map(
          (name) =>
            [
              name,
              pixels[name] === undefined
                ? { ok: false, refusal: "absent" }
                : { ok: true, asset: storedPicture(name), ...pixels[name] },
            ] as const,
        ),
      ),
  }
  let calls = 0
  const session: Session = { agent: "findings", mint: () => `m${String(calls)}` }
  const run = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return fields as Record<string, any>
  }
  const deck = async () => {
    const { deck: id, slides } = await run("createDeck()")
    return { id: id as string, slide: slides[0] as string, fold: () => decks.decks.get(id)! }
  }
  return { run, deck }
}

const codes = (found: Found) => [...found.findings.map(({ code }) => code), ...Object.keys(found.more ?? {})]

const faults: readonly (readonly [string, string, string, string?])[] = [
  [
    "overflow",
    `insert({ parent: s, kind: "shape", text: "Revenue grew twelve percent across every region this year while costs fell", box: { x: 160, y: 300, w: 300, h: 60 } })`,
    `insert({ parent: s, kind: "shape", text: "Revenue grew", box: { x: 160, y: 300, w: 300, h: 60 } })`,
  ],
  [
    "overlap",
    `insert({ parent: s, kind: "text", text: "Revenue grew", box: { x: 160, y: 300, w: 600, h: 60 } }); insert({ parent: s, kind: "text", text: "Costs fell", box: { x: 200, y: 310, w: 600, h: 60 } })`,
    `insert({ parent: s, kind: "text", text: "Revenue grew", box: { x: 160, y: 300, w: 600, h: 60 } }); insert({ parent: s, kind: "text", text: "Costs fell", box: { x: 160, y: 500, w: 600, h: 60 } })`,
  ],
  [
    "off-slide",
    `insert({ parent: s, kind: "shape", box: { x: 1800, y: 600, w: 400, h: 100 } })`,
    `insert({ parent: s, kind: "shape", box: { x: 1400, y: 600, w: 400, h: 100 } })`,
  ],
  [
    "small-text",
    `insert({ parent: s, kind: "text", text: "Source: company filings", size: 10, box: { x: 160, y: 900, w: 600, h: 30 } })`,
    `insert({ parent: s, kind: "text", text: "Source: company filings", textStyle: "body", box: { x: 160, y: 900, w: 900, h: 30 } })`,
  ],
  [
    "lone-word",
    `insert({ parent: s, kind: "text", text: "Revenue grew twelve percent across every region this year while costs fell sharply", box: { x: 120, y: 300, w: 300, h: 60 } })`,
    `insert({ parent: s, kind: "text", text: "Revenue grew twelve percent", box: { x: 160, y: 300, w: 900, h: 60 } })`,
  ],
  [
    "broken-word",
    `insert({ parent: s, kind: "text", text: "Internationalisation", box: { x: 160, y: 300, w: 200, h: 60 } })`,
    `insert({ parent: s, kind: "text", text: "Internationalisation", box: { x: 160, y: 300, w: 900, h: 60 } })`,
  ],
  [
    "line-crosses-text",
    `insert({ parent: s, kind: "text", text: "Revenue grew", box: { x: 400, y: 500, w: 600, h: 60 } }); insert({ parent: s, kind: "line", from: { x: 300, y: 525 }, to: { x: 1100, y: 525 } })`,
    `insert({ parent: s, kind: "text", text: "Revenue grew", box: { x: 400, y: 500, w: 600, h: 60 } }); insert({ parent: s, kind: "line", from: { x: 300, y: 800 }, to: { x: 1100, y: 800 } })`,
  ],
  [
    "rule-crosses-text",
    `insert({ parent: s, kind: "text", text: "Revenue grew", box: { x: 400, y: 500, w: 600, h: 60 } }); insert({ parent: s, kind: "shape", fill: "text", box: { x: 300, y: 524, w: 800, h: 2 } })`,
    `insert({ parent: s, kind: "text", text: "Revenue grew", box: { x: 400, y: 500, w: 600, h: 60 } }); insert({ parent: s, kind: "shape", fill: "text", box: { x: 300, y: 624, w: 800, h: 2 } })`,
  ],
  [
    "line-crossing",
    `insert({ parent: s, kind: "line", arrow: true, from: { x: 300, y: 300 }, to: { x: 1100, y: 700 } }); insert({ parent: s, kind: "line", arrow: true, from: { x: 300, y: 700 }, to: { x: 1100, y: 300 } })`,
    `insert({ parent: s, kind: "line", arrow: true, from: { x: 300, y: 300 }, to: { x: 1100, y: 300 } }); insert({ parent: s, kind: "line", arrow: true, from: { x: 300, y: 700 }, to: { x: 1100, y: 700 } })`,
  ],
  [
    "line-corner",
    `const a = insert({ parent: s, kind: "frame", name: "Client", box: { x: 100, y: 600, w: 100, h: 100 }, fill: "background2" }); const b = insert({ parent: s, kind: "frame", name: "Service", box: { x: 500, y: 600, w: 100, h: 100 }, fill: "background2" }); insert({ parent: s, kind: "line", from: { layer: a, side: "right", along: 1 }, to: { layer: b, side: "left" } })`,
    `const a = insert({ parent: s, kind: "frame", name: "Client", box: { x: 100, y: 600, w: 100, h: 100 }, fill: "background2" }); const b = insert({ parent: s, kind: "frame", name: "Service", box: { x: 500, y: 600, w: 100, h: 100 }, fill: "background2" }); insert({ parent: s, kind: "line", from: { layer: a, side: "right" }, to: { layer: b, side: "left" } })`,
  ],
  [
    "line-bends",
    `const a = insert({ parent: s, kind: "frame", name: "A", box: { x: 100, y: 600, w: 200, h: 100 }, fill: "background2" }); const b = insert({ parent: s, kind: "frame", name: "B", box: { x: 600, y: 200, w: 200, h: 100 }, fill: "background2" }); insert({ parent: s, kind: "line", route: "elbow", from: { layer: a, side: "bottom" }, to: { layer: b, side: "top" } })`,
    `const a = insert({ parent: s, kind: "frame", name: "A", box: { x: 100, y: 200, w: 200, h: 100 }, fill: "background2" }); const b = insert({ parent: s, kind: "frame", name: "B", box: { x: 600, y: 600, w: 200, h: 100 }, fill: "background2" }); insert({ parent: s, kind: "line", route: "elbow", from: { layer: a, side: "bottom" }, to: { layer: b, side: "top" } })`,
  ],
  [
    "low-contrast",
    `insert({ parent: s, kind: "text", text: "Revenue grew", color: "background2", box: { x: 160, y: 300, w: 600, h: 60 } })`,
    `insert({ parent: s, kind: "text", text: "Revenue grew", color: "text", box: { x: 160, y: 300, w: 600, h: 60 } })`,
  ],
  [
    "missing-image",
    `insert({ kind: "block", block: "picture-with-caption", parent: s })`,
    `insert({ kind: "block", block: "picture-with-caption", parent: s, picture: "${large}" })`,
  ],
  [
    "low-resolution",
    `insert({ kind: "block", block: "picture-with-caption", parent: s, picture: "${small}" })`,
    `insert({ kind: "block", block: "picture-with-caption", parent: s, picture: "${large}" })`,
  ],
  [
    "icon-off-style",
    `insert({ parent: s, kind: "icon", icon: "trending-up", box: { x: 160, y: 300, w: 64, h: 64 } })`,
    `insert({ parent: s, kind: "icon", icon: "trending-up", box: { x: 160, y: 300, w: 64, h: 64 } })`,
    "clinical",
  ],
  [
    "off-scale",
    `insert({ parent: s, kind: "text", text: "Revenue grew", size: 37, box: { x: 160, y: 300, w: 900, h: 60 } })`,
    `insert({ parent: s, kind: "text", text: "Revenue grew", textStyle: "body", box: { x: 160, y: 300, w: 900, h: 60 } })`,
  ],
  [
    "off-palette",
    `insert({ parent: s, kind: "shape", fill: "${offTheme}", box: { x: 160, y: 300, w: 400, h: 100 } })`,
    `insert({ parent: s, kind: "shape", fill: "accent1", box: { x: 160, y: 300, w: 400, h: 100 } })`,
  ],
  [
    "off-font",
    `insert({ parent: s, kind: "text", text: "Revenue grew", font: "Comic Neue", box: { x: 160, y: 300, w: 900, h: 60 } })`,
    `insert({ parent: s, kind: "text", text: "Revenue grew", box: { x: 160, y: 300, w: 900, h: 60 } })`,
  ],
]

const checkedLayout = "overflow, overlap, off-slide, small text"

describe("findings names the faults of a slide on request, with the fix, and never writes", () => {
  it.each(faults)(
    "names %s with a line that says what to do, and nothing once it is gone",
    async (code, bad, good, style) => {
      const faulty = agent()
      const one = await faulty.deck()
      await faulty.run(`const s = "${one.slide}"\n${bad}`, one.id)
      const found = (await faulty.run(`findings({ target: "${one.slide}" })`, one.id)).result as Found
      expect(found.clean).toBe(false)
      const named = found.findings.find((each) => each.code === code)
      expect(named, JSON.stringify(found)).toBeDefined()
      expect(named!.node).toBeTypeOf("string")
      expect(named!.note).toMatch(/\.$/)
      const read = (await faulty.run(`get({ target: "${one.slide}" }).problems`, one.id)).result as readonly Finding[]
      for (const each of read)
        expect(found.findings).toContainEqual(
          expect.objectContaining({ code: each.code, node: each.node, note: each.note }),
        )
      const fine = agent(style === undefined ? blank() : blank(style))
      const other = await fine.deck()
      const clear = (await fine.run(`const s = "${other.slide}"\n${good}\nfindings({ target: s })`, other.id))
        .result as Found
      expect(clear).toMatchObject({ clean: true, findings: [] })
      expect(clear.checked).toContain(checkedLayout)
    },
  )

  it("names a line drawn behind a box inside a block that checks its lines, and nothing once the line goes round it", async () => {
    const box = (name: string, x: number): doom.TreeNode => ({
      type: "shape",
      name,
      props: {
        box: { x, y: 500, w: 200, h: 100, rotation: 0, flipH: false, flipV: false },
        fills: [{ kind: "solid", color: { var: "background2" } }],
      },
    })
    const deck = (behind: boolean) => () =>
      doom.doomFromTree({
        theme: themeOf("consulting"),
        slides: [
          {
            children: [
              {
                type: "frame",
                name: "Architecture",
                props: { origin: { block: "architecture", props: {} } },
                children: [
                  box("Client", 100),
                  {
                    ...box("Auth", 600),
                    props: {
                      ...box("Auth", 600).props,
                      box: { x: 600, y: behind ? 500 : 800, w: 200, h: 100, rotation: 0, flipH: false, flipV: false },
                    },
                  },
                  box("Billing", 1100),
                  {
                    type: "shape",
                    name: "Client to Billing",
                    props: (ids) => ({
                      geometry: {
                        kind: "line",
                        start: { node: ids.Client!, site: "r" },
                        end: { node: ids.Billing!, site: "l" },
                        route: "straight",
                        arrows: ["none", "arrow"],
                      },
                      strokes: [{ kind: "solid", color: { var: "text" } }],
                    }),
                  },
                ],
              },
            ],
          },
        ],
      }).doom
    const behind = agent(deck(true))
    const one = await behind.deck()
    const found = (await behind.run("findings()", one.id)).result as Found
    expect(found.findings).toContainEqual(
      expect.objectContaining({
        code: "line-behind-box",
        name: "Client to Billing",
        note: expect.stringContaining("Auth"),
      }),
    )
    const clear = agent(deck(false))
    expect(((await clear.run("findings()", (await clear.deck()).id)).result as Found).clean).toBe(true)
  })
})

const ownSampleFaults: readonly (readonly [string, string])[] = [
  ["block/icon-grid", "icon-off-style"],
  ["kit/cloud-zone", "icon-off-style"],
  ["kit/service-card", "icon-off-style"],
  ["part/icon-badge", "icon-off-style"],
  ["part/arrow", "broken-word"],
  ["part/axis", "broken-word"],
  ["part/connector", "broken-word"],
  ["part/cycle-arc", "broken-word"],
  ["part/row", "broken-word"],
  ["part/sparkline", "broken-word"],
  ["part/cell", "small-text"],
  ["part/header-row", "small-text"],
  ["part/gridline", "overflow"],
  ["part/highlight", "overflow"],
]

describe("findings on the units the drawing check records with a fault in their own sample", () => {
  it.each(ownSampleFaults)("names %s's %s, as the drawing check does", async (id, code) => {
    const unit = units().find((each) => each.id === id)!
    const look = looks().find((each) => drawUnit(unit, each).findings.some((found) => found.code === code))!
    const recorded = new Set(drawUnit(unit, look).findings.map((found) => found.code))
    const named = new Set<string>()
    for (const fold of unitDecks(unit, look)) {
      const { run, deck } = agent(() => fold)
      const found = (await run("findings()", (await deck()).id)).result as Found
      for (const each of found.findings) expect(each.note.length, each.code).toBeGreaterThan(20)
      for (const each of codes(found)) named.add(each)
    }
    expect(named).toContain(code)
    expect([...recorded].filter((each) => !named.has(each))).toEqual([])
  })
})

describe("findings answers an agent's question in the shape it can act on", () => {
  it("names the overflow an edit to a placed block leaves, with its fix, and says clean once the words are cut", async () => {
    const { run, deck } = agent()
    const { id, slide } = await deck()
    const placed = await run(
      `const block = insert({ parent: "${slide}", kind: "block", block: "pictogram" })
const label = get({ target: block }).nodes.find((each) => each.text && each.text.length > 8)
update({ target: label.id, text: label.text + " and a good deal more words that run on past the room this block gave them" })
const found = findings({ target: "${slide}" });
({ label: label.id, text: label.text, found })`,
      id,
    )
    const { label, text, found } = placed.result as { label: string; text: string; found: Found }
    expect(found.clean).toBe(false)
    expect(found.findings[0]).toMatchObject({
      code: "overflow",
      note: expect.stringMatching(/give it \d+ px more height or cut words\.$/),
    })
    const fixed = await run(
      `update({ target: "${label}", text: ${JSON.stringify(text)} })\nfindings({ target: "${slide}" })`,
      id,
    )
    expect(fixed.result).toMatchObject({ clean: true, findings: [] })
  })

  it("draws a block apart before it is placed, names its faults by layer name, and writes nothing", async () => {
    const { run, deck } = agent()
    const { id, fold } = await deck()
    const before = fold()
    const tried = await run(
      `findings(${JSON.stringify({ kind: "block", block: "icon-grid", ...(ownCode.sampleOf("icon-grid", undefined) as object) })})`,
      id,
    )
    expect(tried.runId).toBeUndefined()
    expect(fold()).toBe(before)
    const found = tried.result as Found
    expect(found.checked).toContain("icon-grid, drawn apart on a blank 1920×1080 slide in this deck's style")
    expect(found.findings).not.toHaveLength(0)
    for (const each of found.findings)
      expect(each).toEqual({
        code: "icon-off-style",
        name: expect.stringContaining("icon"),
        note: expect.stringContaining("the Consulting style uses no icons; remove this icon"),
      })
    const plain = await run(`findings({ kind: "block", block: "agenda" })`, id)
    expect(plain.result).toMatchObject({ clean: true, findings: [] })
  })

  it("answers what a block means to refuse as refuses, never as a fault", async () => {
    const unit = units().find((each) => each.id === "block/rag-pipeline")!
    const standard = looks().find((each) => each.id === "consulting.standard")!
    const poster = samplesOf(unit).find((sample) => drawUnit(unit, standard, sample).findings[0]?.code === "refused")
    const props = JSON.stringify({
      kind: "block",
      block: "rag-pipeline",
      ...(ownCode.sampleOf("rag-pipeline", poster) as object),
    })
    const square = agent(blank("consulting", standard.format.size))
    const refusing = (await square.run(`findings(${props})`, (await square.deck()).id)).result as Found
    expect(refusing).toMatchObject({
      clean: false,
      findings: [],
      refuses: { note: expect.stringContaining("rag-pipeline") },
    })
    const wide = agent()
    const drawn = (await wide.run(`findings(${props})`, (await wide.deck()).id)).result as Found
    expect(drawn.refuses).toBeUndefined()
  })

  it("refuses a block that does not exist and a layer that does not exist, as insert and get do", async () => {
    const { run, deck } = agent()
    const { id } = await deck()
    expect(await run(`findings({ kind: "block", block: "nope" })`, id)).toMatchObject({ ok: false, field: "block" })
    expect(await run(`findings({ target: "n:404" })`, id)).toMatchObject({ ok: false, refusal: "dead" })
  })

  it("lists the worst ten and counts the rest by code", async () => {
    const { run, deck } = agent()
    const { id, slide } = await deck()
    const shapes = Array.from(
      { length: 12 },
      (_, at) =>
        `insert({ parent: "${slide}", kind: "shape", box: { x: 1850, y: ${String(at * 80)}, w: 200, h: 60 } })`,
    )
    const found = (
      await run(
        `${shapes.join("\n")}\ninsert({ parent: "${slide}", kind: "shape", fill: "${offTheme}", box: { x: 160, y: 300, w: 400, h: 100 } })\nfindings()`,
        id,
      )
    ).result as Found
    expect(found.findings).toHaveLength(10)
    expect(found.findings.every((each) => each.code === "off-slide")).toBe(true)
    expect(found.more).toEqual({ "off-slide": 2, "off-palette": 1 })
  })

  it("keeps to the layers a selection names", async () => {
    const { run, deck } = agent()
    const { id, slide } = await deck()
    const found = (
      await run(
        `const off = insert({ parent: "${slide}", kind: "shape", box: { x: 1850, y: 100, w: 200, h: 60 } })
const odd = insert({ parent: "${slide}", kind: "shape", fill: "${offTheme}", box: { x: 160, y: 300, w: 400, h: 100 } })
findings({ targets: [odd] })`,
        id,
      )
    ).result as Found
    expect(found.checked).toMatch(/^1 selected layer and 0 layers inside: /)
    expect(found.findings.map(({ code }) => code)).toEqual(["off-palette"])
  })

  it("says the layout went unchecked when the fonts cannot be read, so no one takes it for clean", async () => {
    const { run, deck } = agent(blank(), async () => "fonts")
    const { id } = await deck()
    const found = (await run("findings()", id)).result as Found
    expect(found.clean).toBe(false)
    expect(found.checked).not.toContain(checkedLayout)
    expect(found.note).toContain("The layout went unchecked: the deck's fonts could not be read")
  })
})
