import { storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { ownCode } from "@airdesign/taste/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Finding = { readonly code: string; readonly node?: string; readonly name?: string; readonly note: string }
type Found = {
  readonly checked: string
  readonly clean: boolean
  readonly findings: readonly Finding[]
  readonly advisories?: readonly Finding[]
  readonly refuses?: { readonly field: string; readonly note: string }
  readonly note?: string
}

const seen = (found: Found) => [...found.findings, ...(found.advisories ?? [])]

const large = "b".repeat(64)
const themeOf = (id: string) => styles.find((style) => style.id === id)!.theme
const blank = () => doom.doomFromTree({ theme: themeOf("consulting"), slides: [{ children: [] }] }).doom

function agent(start: () => doom.Doom = blank, blind: readonly string[] = [], miss: "absent" | "store" = "absent") {
  const decks = memoryDecks(start)
  const seeing: DeckHost = {
    ...decks,
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
    images: async (_deck, names) =>
      new Map(
        names.map(
          (name) =>
            [
              name,
              name === large
                ? { ok: true, asset: storedPicture(name), width: 2400, height: 1800 }
                : { ok: false, refusal: miss },
            ] as const,
        ),
      ),
  }
  const host = Object.fromEntries(Object.entries(seeing).filter(([key]) => !blind.includes(key))) as DeckHost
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
    return { id: id as string, slide: slides[0] as string }
  }
  return { run, deck }
}

const broken = "c".repeat(64)
const photo = () =>
  doom.doomFromTree({
    theme: themeOf("consulting"),
    slides: [
      {
        children: [
          {
            type: "shape",
            name: "Photo",
            props: {
              box: { x: 160, y: 200, w: 800, h: 450, rotation: 0, flipH: false, flipV: false },
              fills: [{ kind: "image", asset: broken, fit: "fill" }],
            },
          },
        ],
      },
    ],
  }).doom

describe("findings never answers clean for what it did not see", () => {
  it("names a picture whose file cannot be read, on its layer, and nothing once it has its picture again", async () => {
    const { run, deck } = agent(photo)
    const { id } = await deck()
    const found = (await run("findings()", id)).result as Found
    expect(found.clean).toBe(false)
    const named = found.findings.find((each) => each.code === "missing-image")
    expect(named).toMatchObject({ name: "Photo", note: expect.stringContaining("cannot be read") })
    const fixed = await run(`update({ target: "${named!.node!}", fill: { image: "${large}" } })\nfindings()`, id)
    expect(fixed.result).toMatchObject({ clean: true, findings: [] })
  })

  it("says pictures went unchecked when the server cannot read picture files", async () => {
    const { run, deck } = agent(photo, ["images"])
    const found = (await run("findings()", (await deck()).id)).result as Found
    expect(found.clean).toBe(false)
    expect(found.checked).not.toContain("pictures")
    expect(found.note).toContain("Pictures went unchecked")
  })

  it("does not call a picture missing when the store failed to answer, and does not call the deck clean", async () => {
    const { run, deck } = agent(photo, [], "store")
    const found = (await run("findings()", (await deck()).id)).result as Found
    expect(found.clean).toBe(false)
    expect(found.findings.map((each) => each.code)).not.toContain("missing-image")
    expect(found.checked).not.toContain("pictures")
    expect(found.note).toContain("Pictures went unchecked")
  })

  it("says the layout went unchecked when the server cannot measure text", async () => {
    const { run, deck } = agent(blank, ["measure"])
    const { id, slide } = await deck()
    const found = (
      await run(
        `insert({ parent: "${slide}", kind: "text", text: "Revenue grew", box: { x: 160, y: 300, w: 600, h: 60 } })\nfindings()`,
        id,
      )
    ).result as Found
    expect(found.clean).toBe(false)
    expect(found.note).toContain("The layout went unchecked: this server cannot measure text")
  })
})

describe("findings takes a block only with kind block, as insert does", () => {
  it.each([
    ["block", `findings({ block: "agenda" })`],
    ["box", `findings({ box: { x: 0, y: 0, w: 900, h: 600 } })`],
    ["kind", `findings({ kind: "slide" })`],
  ])("refuses a stray %s and names the call that works", async (field, script) => {
    const { run, deck } = agent()
    const answer = await run(script, (await deck()).id)
    expect(answer).toMatchObject({ ok: false, field, note: expect.stringContaining(`findings({ kind: "block"`) })
  })

  it("names the box when only the box keeps a block from being drawn", async () => {
    const { run, deck } = agent()
    const found = (
      await run(`findings({ kind: "block", block: "agenda", box: { x: 0, y: 0, w: 1e9, h: 1e9 } })`, (await deck()).id)
    ).result as Found
    expect(found.refuses).toMatchObject({ field: "box", note: expect.not.stringContaining("1e15") })
  })

  it("names each layer once in the notes for a block drawn before it is placed", async () => {
    const { run, deck } = agent()
    const found = (
      await run(
        `findings(${JSON.stringify({ kind: "block", block: "icon-grid", ...(ownCode.sampleOf("icon-grid", undefined) as object) })})`,
        (await deck()).id,
      )
    ).result as Found
    expect(seen(found)).not.toHaveLength(0)
    for (const { name, note } of seen(found)) expect(note.split(name!).length - 1, note).toBe(1)
  })
})

type Fix = (note: string, ids: Readonly<Record<string, string>>) => string

const fixes: readonly (readonly [string, string, Fix])[] = [
  [
    "lone-word",
    `insert({ parent: s, kind: "shape", name: "Card", fill: "background2", text: "Revenue grew twelve percent across every region this year while costs fell sharply", box: { x: 120, y: 300, w: 300, h: 400 } })`,
    (note, { Card }) =>
      `update({ target: "${Card!}", box: { w: ${String(300 + Number(/by (\d+) px/.exec(note)![1]))} } })`,
  ],
  [
    "rule-crosses-text",
    `insert({ parent: s, kind: "text", name: "Label", text: "Pipeline", box: { x: 600, y: 300, w: 400, h: 60 } }); insert({ parent: s, kind: "shape", name: "Rule", fill: "text", box: { x: 649, y: 100, w: 2, h: 600 } })`,
    (note, { Rule }) => {
      const [, axis, at] = /move the rule to (x|y) (\d+)/.exec(note)!
      return `update({ target: "${Rule!}", box: { ${axis!}: ${at!} } })`
    },
  ],
  [
    "line-crossing",
    `insert({ parent: s, kind: "line", name: "L1", arrow: true, from: { x: 200, y: 200 }, to: { x: 900, y: 900 } }); insert({ parent: s, kind: "line", name: "L2", arrow: true, from: { x: 900, y: 200 }, to: { x: 200, y: 900 } })`,
    (note, { L1, L2 }) => {
      const [first, second] = [...note.matchAll(/at (\{ x: \d+, y: \d+ \})/g)].map((each) => each[1]!)
      return `update({ target: "${L1!}", to: ${first!} }); update({ target: "${L2!}", to: ${second!} })`
    },
  ],
  [
    "line-crossing",
    `const a = insert({ parent: s, kind: "frame", name: "Web", box: { x: 200, y: 200, w: 160, h: 100 }, fill: "background2" }); const b = insert({ parent: s, kind: "frame", name: "Api", box: { x: 200, y: 700, w: 160, h: 100 }, fill: "background2" }); const c = insert({ parent: s, kind: "frame", name: "Db", box: { x: 1200, y: 200, w: 160, h: 100 }, fill: "background2" }); const d = insert({ parent: s, kind: "frame", name: "Cache", box: { x: 1200, y: 700, w: 160, h: 100 }, fill: "background2" }); insert({ parent: s, kind: "line", name: "L1", from: { layer: a, side: "right" }, to: { layer: d, side: "left" } }); insert({ parent: s, kind: "line", name: "L2", from: { layer: b, side: "right" }, to: { layer: c, side: "left" } })`,
    (note) => {
      const [one, two] = [...note.matchAll(/\(([^)]+:\d+)\)/g)].slice(-2).map((each) => each[1]!)
      return `const [p, q] = [get({ target: "${one!}" }).nodes[0].box, get({ target: "${two!}" }).nodes[0].box]; update({ target: "${one!}", box: { x: q.x, y: q.y } }); update({ target: "${two!}", box: { x: p.x, y: p.y } })`
    },
  ],
]

describe("a fix line applied as written clears its finding and raises no other", () => {
  it.each(fixes)("%s", async (code, bad, fix) => {
    const { run, deck } = agent()
    const { id, slide } = await deck()
    const before = (await run(`const s = "${slide}"\n${bad};\nfindings({ target: s })`, id)).result as Found
    const named = seen(before).find((each) => each.code === code)
    expect(named, JSON.stringify(before)).toBeDefined()
    const ids = Object.fromEntries([
      ...seen(before).flatMap((each) => (each.name === undefined ? [] : [[each.name, each.node!] as const])),
      ...[...named!.note.matchAll(/"?(\w+)"? \(([^)]+:\d+)\)/g)].map(([, name, node]) => [name!, node!] as const),
    ])
    const applied = await run(`${fix(named!.note, ids)}\nfindings({ target: "${slide}" })`, id)
    const after = applied.result as Found
    expect(after, `${named!.note} ${JSON.stringify(applied)}`).toMatchObject({ clean: true, findings: [] })
    expect(after.advisories, JSON.stringify(after)).toBeUndefined()
  })

  it("widens a lone word's box only as far as the last word and some room need, far short of one line", async () => {
    const { run, deck } = agent()
    const { id, slide } = await deck()
    const found = (await run(`const s = "${slide}"\n${fixes[0]![1]};\nfindings({ target: s })`, id)).result as Found
    const extra = Number(/by (\d+) px/.exec(seen(found).find((each) => each.code === "lone-word")!.note)![1])
    expect(extra).toBeGreaterThan(0)
    expect(extra).toBeLessThan(400)
  })
})
