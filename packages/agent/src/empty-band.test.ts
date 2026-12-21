import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Said = { readonly code: string; readonly note: string; readonly node?: string }
type Answer = {
  readonly ok: boolean
  readonly problems?: readonly Said[]
  readonly result?: unknown
  readonly note?: string
}

const theme = styles.find((style) => style.id === "consulting")!.theme

const blank = () => doom.doomFromTree({ theme, slides: [{ children: [] }] }).doom

function agent(initial: ReadonlyMap<string, doom.Doom> = new Map()) {
  const host: DeckHost = {
    ...memoryDecks(blank, initial),
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  }
  let calls = 0
  const session: Session = { agent: "quarter", mint: () => `m${String(calls)}` }
  return async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return answer.fields as Answer & { readonly deck?: string }
  }
}

const head = `const v = variables({})
const s = get().slides[0]
const title = insert({ parent: s, kind: "text", textStyle: "title", text: "Revenue grew twelve percent in three years", box: { x: 120, y: 80, w: 1680, h: 70 } })
const source = insert({ parent: s, kind: "text", textStyle: "caption", text: "Source: company filings", box: { x: 120, y: 990, w: 1680, h: 32 } })
`

const bandOf = (problems: readonly Said[] = []) => problems.find(({ code }) => code === "empty-band")

type Run = ReturnType<typeof agent>
const advice = async (run: Run, deck?: string) =>
  ((await run("findings()", deck)).result as { readonly advisories?: readonly Said[] }).advisories ?? []

const boxIn = (note: string, after: string) => {
  const found = note.slice(note.indexOf(after)).match(/\{ x: (-?\d+), y: (-?\d+), w: (\d+), h: (\d+) \}/)
  if (found === null) throw new Error(`no box after "${after}" in: ${note}`)
  const [, x, y, w, h] = found.map(Number)
  return { x: x!, y: y!, w: w!, h: h! }
}

const resized = (note: string) =>
  [...note.matchAll(/the box of (.+?) to (\{ x: -?\d+, y: -?\d+, w: \d+, h: \d+ \})/g)].map(([, named, box]) => {
    const id = named!.match(/([a-z0-9]+:\d+)\)?$/)?.[1] ?? ""
    return `update({ target: "${id}", box: ${box!.replace(/(\w): /g, '"$1": ')} })`
  })

const moving = (note: string) => {
  const found = note.match(/ (down|up) (\d+) px, so they start/)
  if (found === null) throw new Error(`no move in: ${note}`)
  const by = (found[1] === "down" ? 1 : -1) * Number(found[2])
  return `for (const n of get({ target: s }).nodes) if (n.parent === s && n.id !== title && n.id !== source) update({ target: n.id, box: { y: n.box.y + ${String(by)} } })`
}

const bars = `const draw = (b) => {
  const made = []
  const values = [40, 55, 62, 70, 81]
  const slot = b.w / values.length
  values.forEach((value, at) => {
    const tall = (b.h - 40) * value / 100
    made.push(insert({ parent: s, kind: "shape", fill: at === 4 ? "accent1" : "background2", box: { x: b.x + at * slot + slot * 0.2, y: b.y + b.h - 40 - tall, w: slot * 0.6, h: tall } }))
    made.push(insert({ parent: s, kind: "text", textStyle: "label", text: String(2021 + at), box: { x: b.x + at * slot, y: b.y + b.h - 32, w: slot, h: 32 } }))
  })
  return made
}
`

const table = `const draw = (b) => {
  const made = []
  const rows = [["Market", "2024", "2025"], ["France", "12", "14"], ["Spain", "9", "11"], ["Italy", "7", "10"]]
  const rowH = b.h / rows.length
  const colW = b.w / rows[0].length
  rows.forEach((row, r) => row.forEach((cell, c) => {
    made.push(insert({ parent: s, kind: "text", textStyle: r === 0 ? "label" : "body", text: cell, alignV: "center", box: { x: b.x + c * colW, y: b.y + r * rowH, w: colW, h: rowH } }))
  }))
  return made
}
`

const cases = [
  {
    name: "two blocks side by side, each given a short box",
    build: `insert({ kind: "block", block: "column", parent: s, box: { x: 120, y: 280, w: 800, h: 360 } })\ninsert({ kind: "block", block: "column", parent: s, box: { x: 1000, y: 280, w: 800, h: 360 } })`,
    follow: (note: string) => resized(note).join("\n"),
  },
  {
    name: "a block pushed to the foot of the body under an empty top",
    build: `insert({ kind: "block", block: "column", parent: s, box: { x: 120, y: 600, w: 1680, h: 360 } })`,
    follow: (note: string) => resized(note).join("\n"),
  },
  {
    name: "a block given a box over the top third of the body",
    build: `insert({ kind: "block", block: "column", parent: s, box: { x: 120, y: 280, w: 1680, h: 340 } })`,
    follow: (note: string) => resized(note).join("\n"),
  },
  {
    name: "a hand-drawn chart over the top half of the body",
    build: `${bars}draw({ x: 120, y: 280, w: 1680, h: 320 })`,
    follow: (note: string) =>
      `${bars}for (const n of get({ target: s }).nodes) if (n.parent === s && n.id !== title && n.id !== source) remove({ target: n.id })\ndraw(${JSON.stringify(boxIn(note, "draw them again across"))})`,
  },
  {
    name: "a table of text layers over the top of the body",
    build: `${table}draw({ x: 120, y: 280, w: 1680, h: 240 })`,
    follow: (note: string) =>
      `${table}for (const n of get({ target: s }).nodes) if (n.parent === s && n.id !== title && n.id !== source) remove({ target: n.id })\ndraw(${JSON.stringify(boxIn(note, "draw them again across"))})`,
  },
  {
    name: "a single text layer of points at the top of the body",
    build: `insert({ parent: s, kind: "text", textStyle: "body", text: "- Prices rose in every market\\n- Volumes held in the south\\n- Mix shifted to premium lines", box: { x: 120, y: 280, w: 1680, h: 150 } })`,
    follow: moving,
  },
  {
    name: "a number in a card and a note beside it at the top of the body",
    build: `const card = insert({ parent: s, kind: "frame", layout: "column", gap: 8, padding: 16, fill: "background2", box: { x: 120, y: 280, w: 600, h: 200 } })
insert({ parent: card, kind: "text", textStyle: "body", text: "Revenue" })
insert({ parent: card, kind: "text", textStyle: "bigNumber", text: "$4.2M" })
insert({ parent: s, kind: "text", textStyle: "caption", text: "Plan was $3.8M", box: { x: 800, y: 280, w: 1000, h: 32 } })`,
    follow: moving,
  },
  {
    name: "a small shape alone at the top of the body",
    build: `insert({ parent: s, kind: "shape", fill: "accent1", box: { x: 120, y: 280, w: 96, h: 96 } })`,
    follow: moving,
  },
]

describe("an empty band under the body is named as advice, never as a problem, and its fix clears it", () => {
  it.each(cases)("$name", async ({ build, follow }) => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const made = await run(`${head}${build}`, deck)
    expect(bandOf(made.problems)).toBeUndefined()
    const named = bandOf(await advice(run, deck))
    expect(named, JSON.stringify(made)).toBeDefined()
    expect(named!.note).toMatch(/; .+\.$/)
    const fixed = await run(
      `const s = get().slides[0]\nconst [title, source] = get({ target: s }).nodes.filter((n) => n.parent === s && n.kind === "text").map((n) => n.id)\n${follow(named!.note)}`,
      deck,
    )
    expect(fixed.ok, JSON.stringify(fixed)).toBe(true)
    expect(fixed.problems ?? [], JSON.stringify(fixed.problems)).toEqual([])
    expect(await advice(run, deck)).toEqual([])
  })

  it("does not loop with body-gap: a sparse slide moved to the middle of a deck's body stays clear", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const filled = (at: number) => `{ const t = insert({ kind: "slide" })
insert({ parent: t, kind: "text", textStyle: "title", text: "Costs fell in region ${String(at)}", box: { x: 120, y: 80, w: 1680, h: 70 } })
insert({ parent: t, kind: "shape", fill: "accent1", box: { x: 120, y: 280, w: 1680, h: 680 } })
insert({ parent: t, kind: "text", textStyle: "caption", text: "Source: company filings", box: { x: 120, y: 990, w: 1680, h: 32 } }) }`
    const made = await run(
      `${head}const card = insert({ parent: s, kind: "frame", layout: "column", gap: 8, padding: 16, fill: "background2", box: { x: 120, y: 280, w: 600, h: 200 } })
insert({ parent: card, kind: "text", textStyle: "body", text: "Revenue" })
insert({ parent: card, kind: "text", textStyle: "bigNumber", text: "$4.2M" })
${[1, 2, 3].map(filled).join("\n")}`,
      deck,
    )
    const named = bandOf(await advice(run, deck))
    expect(named, JSON.stringify(made.problems)).toBeDefined()
    const fixed = await run(
      `const s = get().slides[0]\nconst [title, source] = get({ target: s }).nodes.filter((n) => n.parent === s && n.kind === "text").map((n) => n.id)\n${moving(named!.note)}\n;findings()`,
      deck,
    )
    const found = fixed.result as { readonly findings: readonly Said[]; readonly advisories?: readonly Said[] }
    expect(found.findings, JSON.stringify(found)).toEqual([])
    expect(found.advisories ?? [], JSON.stringify(found)).toEqual([])
  })

  it("names labels under the readable size with the size and width that fit, and following it leaves no problem", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const made = await run(
      `${head};[0, 1, 2, 3, 4].forEach((at) => {
  insert({ parent: s, kind: "shape", fill: "accent1", box: { x: 160 + at * 336, y: 400, w: 200, h: 500 } })
  insert({ parent: s, kind: "text", textStyle: "label", size: 12, text: "FY" + String(2021 + at) + " actuals", box: { x: 175 + at * 336, y: 912, w: 170, h: 30 } })
})`,
      deck,
    )
    const small = (made.problems ?? []).filter(({ code }) => code === "small-text")
    expect(small, JSON.stringify(made)).toHaveLength(5)
    const follow = small.map(({ node, note }) => {
      const wide = Number(note.match(/widen its box to (\d+) px/)?.[1] ?? 170)
      return `update({ target: "${node!}", size: Number("${note.match(/set size: (\d+)/)![1]!}"), box: { w: ${String(wide)} } })`
    })
    const fixed = await run(follow.join("\n"), deck)
    expect(fixed.ok, JSON.stringify(fixed)).toBe(true)
    expect(fixed.problems ?? [], JSON.stringify(fixed.problems)).toEqual([])
  })

  it("never names a width that runs small text past the slide's edge, and cutting the words as it says clears it", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const said = "Freight costs rose nine percent as carriers added fuel surcharges in every region we serve"
    const made = await run(
      `${head}insert({ parent: s, kind: "shape", fill: "accent1", box: { x: 120, y: 280, w: 1200, h: 680 } })
insert({ parent: s, kind: "text", textStyle: "caption", size: 12, text: "${said}", box: { x: 1500, y: 300, w: 320, h: 120 } })`,
      deck,
    )
    const small = (made.problems ?? []).find(({ code }) => code === "small-text")
    expect(small?.note, JSON.stringify(made)).toMatch(/: cut them to about \d+ characters\.$/)
    const keep = Number(small!.note.match(/about (\d+) characters/)![1])
    const words = said.split(" ")
    const cut = words.filter((_, at) => words.slice(0, at + 1).join(" ").length <= keep).join(" ")
    const fixed = await run(`update({ target: "${small!.node!}", size: 16, text: "${cut}" })`, deck)
    expect(fixed.ok, JSON.stringify(fixed)).toBe(true)
    const left = (fixed.problems ?? []).map(({ code }) => code)
    expect(left, JSON.stringify(fixed.problems)).not.toContain("small-text")
    expect(left).not.toContain("off-slide")
    expect(left).not.toContain("overflow")
  })

  it("stays quiet on a slide a person made, even when an agent edits it", async () => {
    const tab = crypto.randomUUID().replaceAll("-", "").slice(0, 10)
    const made = (n: number) => doom.nodeId(`${tab}:${String(n)}`)
    const blank = doom.doomFromTree({ theme, slides: [{ children: [] }] })
    const slide = blank.slides[0]!
    const at = doom.orderKeyBetween(null, null)
    const person = doom.applyEdit(blank.doom, {
      once: "person",
      author: { kind: "person", id: tab },
      rev: doom.rev(blank.doom.rev + 1),
      writes: [
        { node: made(1), prop: "type", value: "shape" },
        { node: made(1), prop: "parent", value: { id: slide, at } },
        {
          node: made(1),
          prop: "box",
          value: { x: 120, y: 280, w: 1680, h: 200, rotation: 0, flipH: false, flipV: false },
        },
        { node: made(1), prop: "fills", value: [{ kind: "solid", color: { var: "accent1" } }] },
      ],
    } as never) as doom.Doom
    const run = agent(new Map([["deck", person]]))
    const titled = await run(
      `insert({ parent: "${slide}", kind: "text", textStyle: "title", text: "Where we sell", box: { x: 120, y: 80, w: 1680, h: 70 } })\ninsert({ parent: "${slide}", kind: "text", textStyle: "caption", text: "Source: company filings", box: { x: 120, y: 990, w: 1680, h: 32 } })`,
      "deck",
    )
    expect(titled.ok, JSON.stringify(titled)).toBe(true)
    expect(bandOf(await advice(run, "deck"))).toBeUndefined()
  })
})
