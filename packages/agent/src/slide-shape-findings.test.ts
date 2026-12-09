import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Found = {
  readonly clean: boolean
  readonly findings: readonly { readonly code: string; readonly note: string }[]
}

const blank = () =>
  doom.doomFromTree({ theme: styles.find((style) => style.id === "consulting")!.theme, slides: [{ children: [] }] })
    .doom

async function found(script: string): Promise<Found> {
  const decks = memoryDecks(blank)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "shape", mint: () => `m${String(calls)}` }
  const run = async (said: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { script: said, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return answer.fields as Record<string, unknown>
  }
  const { deck } = await run("createDeck()")
  return (await run(`const s = get().slides[0]\n${script}\nfindings()`, deck as string)).result as Found
}

const title = (on: string, words: string) =>
  `insert({ parent: ${on}, kind: "text", textStyle: "title", text: "${words}", box: { x: 120, y: 80, w: 1680, h: 70 } })`
const fill = (on: string, y: number, h: number) =>
  `insert({ parent: ${on}, kind: "shape", fill: "accent1", box: { x: 120, y: ${String(y)}, w: 1680, h: ${String(h)} } })`
const source = (on: string, y: number) =>
  `insert({ parent: ${on}, kind: "text", textStyle: "caption", text: "Source: company filings", box: { x: 120, y: ${String(y)}, w: 1680, h: 32 } })`
const columns = (tall: number) =>
  [0, 1, 2, 3, 4]
    .map(
      (at) =>
        `insert({ parent: s, kind: "shape", fill: "accent1", box: { x: ${String(200 + at * 320)}, y: ${String(700 - tall)}, w: 120, h: ${String(tall)} } }); insert({ parent: s, kind: "text", text: "Excluding retail and wholesale jobs", box: { x: ${String(160 + at * 320)}, y: 712, w: 200, h: 150 } })`,
    )
    .join("\n")
const second = (body: string) => `${title("s", "Revenue grew twelve percent")}
${fill("s", 260, 640)}
${source("s", 990)}
const t = insert({ kind: "slide" })
${title("t", "Costs fell")}
${body}`

const cases: readonly (readonly [string, string, string])[] = [
  [
    "placeholder",
    `insert({ parent: s, kind: "text", text: "Source: [Data source to be confirmed]", box: { x: 160, y: 900, w: 1400, h: 40 } })`,
    `insert({ parent: s, kind: "text", text: "Payments [Software System] calls Ledger [can retry]", box: { x: 160, y: 900, w: 1400, h: 40 } })`,
  ],
  [
    "empty-band",
    `${title("s", "Revenue grew")}\n${fill("s", 280, 200)}`,
    `${title("s", "Revenue grew")}\n${fill("s", 280, 640)}`,
  ],
  [
    "squeezed-chart",
    `${title("s", "Jobs by definition")}\n${columns(50)}`,
    `${title("s", "Jobs by definition")}\n${columns(400)}`,
  ],
  ["body-gap", second(fill("t", 360, 560)), second(fill("t", 260, 640))],
  [
    "source-moves",
    second(`${fill("t", 260, 600)}\n${source("t", 930)}`),
    second(`${fill("t", 260, 600)}\n${source("t", 990)}`),
  ],
]

describe("findings names what a designer sees on a slide or across slides, with the fix", () => {
  it.each(cases)("names %s once, and nothing on a slide that looks close but is fine", async (code, bad, good) => {
    const faulty = await found(bad)
    const named = faulty.findings.filter((each) => each.code === code)
    expect(named, JSON.stringify(faulty)).toHaveLength(1)
    expect(named[0]!.note).toMatch(/; .+\.$/)
    expect(await found(good)).toMatchObject({ clean: true, findings: [] })
  })
})
