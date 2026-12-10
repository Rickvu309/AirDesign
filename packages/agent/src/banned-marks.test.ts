import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Finding = { readonly code: string; readonly node?: string; readonly note: string }

const theme = styles.find((style) => style.id === "consulting")!.theme
const box = (y: number) => ({ x: 160, y, w: 1200, h: 60, rotation: 0, flipH: false, flipV: false })
const persons = () =>
  doom.doomFromTree({
    theme,
    slides: [
      {
        children: [
          {
            type: "shape",
            name: "Person's line",
            props: { box: box(600), text: doom.textFromMarkdown("Revenue grew \u2014 as I wrote it", "body") },
          },
        ],
      },
    ],
  }).doom

function agent(start: () => doom.Doom) {
  const decks = memoryDecks(start)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "marks", mint: () => `m${String(calls)}` }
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
  return run
}

const codes = (problems: readonly Finding[] | undefined) => (problems ?? []).map(({ code }) => code)
const marked = (problems: readonly Finding[] | undefined) =>
  (problems ?? []).filter(({ code }) => code === "em-dash" || code === "middle-dot")

describe("an agent that writes an em dash or a middle dot is told what to write instead, and nothing is refused", () => {
  it("names the cover line in the edit answer and in findings, and following the fix line clears both", async () => {
    const run = agent(persons)
    const { deck, slides } = await run("createDeck()")
    const edit = await run(
      `insert({ parent: "${String(slides[0])}", kind: "text", name: "Cover line", text: "Northwind Retail \u00b7 Board of directors", box: { x: 160, y: 300, w: 1200, h: 60 } })`,
      deck,
    )
    expect(edit.ok).not.toBe(false)
    const [named] = marked(edit.problems)
    expect(named).toMatchObject({ code: "middle-dot" })
    expect(named!.note).toContain('write "Northwind Retail, Board of directors"')
    const found = (await run("findings()", deck)).result as { findings: readonly Finding[] }
    expect(codes(marked(found.findings))).toContain("middle-dot")
    expect(codes(marked((await run("get()", deck)).problems))).toEqual([])
    const fixed = await run(`update({ target: "${named!.node!}", text: "Northwind Retail, Board of directors" })`, deck)
    expect(marked(fixed.problems)).toEqual([])
    const after = (await run("findings()", deck)).result as { findings: readonly Finding[] }
    expect(marked(after.findings).filter(({ node }) => node === named!.node)).toEqual([])
  })

  it("leaves a person's dash out of an agent's edit answer when the agent only restyles that text", async () => {
    const run = agent(persons)
    const { deck } = await run("createDeck()")
    const found = (await run("findings()", deck)).result as { findings: readonly Finding[] }
    const [line] = marked(found.findings)
    expect(line).toMatchObject({ code: "em-dash", note: expect.stringContaining("Person's line") })
    const own = await run(`update({ target: "${line!.node!}", box: { x: 160, y: 640, w: 1200, h: 60 } })`, deck)
    expect(own.ok).not.toBe(false)
    expect(marked(own.problems)).toEqual([])
    const kept = await run(`update({ target: "${line!.node!}", text: "**Revenue grew \u2014 as I wrote it**" })`, deck)
    expect(kept.ok).not.toBe(false)
    expect(marked(kept.problems)).toEqual([])
    const added = await run(
      `update({ target: "${line!.node!}", text: "Revenue grew \u2014 as I wrote it \u2014 and more" })`,
      deck,
    )
    expect(codes(marked(added.problems))).toEqual(["em-dash"])
  })

  it("keeps an agent's own em dash in a block's label when the block's data changes, and names it once", async () => {
    const run = agent(persons)
    const peers = (east: number) => [
      ["West hub", 81],
      ["East hub", east],
      ["North hub", 72],
    ]
    const { deck, slides } = await run("createDeck()")
    const placed = await run(
      `insert({ kind: "block", block: "peer-strip", parent: "${String(slides[0])}", peers: ${JSON.stringify(peers(90))}, box: { x: 120, y: 280, w: 1680, h: 640 } })`,
      deck,
    )
    const strip = placed.result as string
    const layers = (await run(`get({ target: "${strip}" }).layers`, deck)).result as string
    const [, west, words] = /(\S+) text[^\n]*text="(West hub[^"]*)"/u.exec(layers)!
    const dashed = words!.replace(/: /u, " \u2014 ")
    const typed = await run(`update({ target: "${west!}", text: "${dashed}" })`, deck)
    expect(codes(marked(typed.problems))).toEqual(["em-dash"])
    const redrawn = await run(`update({ target: "${strip}", props: { peers: ${JSON.stringify(peers(95))} } })`, deck)
    expect(redrawn.ok).not.toBe(false)
    const after = (await run(`get({ target: "${strip}" }).layers`, deck)).result as string
    expect(after).toContain(`text="${dashed}"`)
    expect(after).toContain("East hub: 95")
  })
})

describe("an agent that draws an accent bar is told it is decoration, and nothing is refused", () => {
  it("names a coloured bar on a card's top edge in the edit answer and in findings, and removing it clears both", async () => {
    const run = agent(persons)
    const { deck, slides } = await run("createDeck()")
    const slide = String(slides[0])
    const edit = await run(
      [
        `const card = insert({ parent: "${slide}", kind: "frame", name: "Card", box: { x: 160, y: 300, w: 600, h: 240 }, fill: "background2" })`,
        `insert({ parent: card, kind: "shape", name: "Top bar", box: { x: 0, y: 0, w: 600, h: 4 }, fill: "accent1" })`,
        `insert({ parent: card, kind: "text", name: "Figure", text: "Revenue grew 12%", box: { x: 24, y: 32, w: 500, h: 60 } })`,
      ].join("\n"),
      deck,
    )
    expect(edit.ok).not.toBe(false)
    const named = (edit.problems as readonly Finding[]).find(({ code }) => code === "accent-bar")
    expect(named?.note).toContain("is decoration, not content")
    const found = (await run("findings()", deck)).result as { findings: readonly Finding[] }
    expect(codes(found.findings)).toContain("accent-bar")
    const removed = await run(`remove({ target: "${named!.node!}" })`, deck)
    expect(codes(removed.problems)).not.toContain("accent-bar")
    const after = (await run("findings()", deck)).result as { findings: readonly Finding[] }
    expect(codes(after.findings)).not.toContain("accent-bar")
  })
})
