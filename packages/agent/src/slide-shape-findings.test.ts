import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Found = {
  readonly clean: boolean
  readonly findings: readonly { readonly code: string; readonly note: string }[]
  readonly advisories?: readonly { readonly code: string; readonly note: string }[]
}

const seen = (found: Found) => [...found.findings, ...(found.advisories ?? [])]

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
const columns = (tall: number, step = 10) =>
  [0, 1, 2, 3, 4]
    .map(
      (at) =>
        `insert({ parent: s, kind: "shape", fill: "accent1", box: { x: ${String(200 + at * 320)}, y: ${String(700 - tall - at * step)}, w: 120, h: ${String(tall + at * step)} } }); insert({ parent: s, kind: "text", text: "Excluding retail and wholesale jobs", box: { x: ${String(160 + at * 320)}, y: 712, w: 200, h: 150 } })`,
    )
    .join("\n")
const second = (body: string) => `${title("s", "Revenue grew twelve percent")}
${fill("s", 260, 640)}
${source("s", 990)}
const t = insert({ kind: "slide" })
${title("t", "Costs fell")}
${body}`

const shapeCodes = new Set(["placeholder", "empty-band", "squeezed-chart", "body-gap", "source-moves"])
const shapeFound = async (script: string) => seen(await found(script)).filter(({ code }) => shapeCodes.has(code))
const deck = (...bodies: readonly string[]) =>
  bodies.map((body, at) => (at === 0 ? body : `{ const s = insert({ kind: "slide" })\n${body} }`)).join("\n")
const words = (on: string, said: string, y: number, h = 40, x = 120, w = 1680) =>
  `insert({ parent: ${on}, kind: "text", text: ${JSON.stringify(said)}, box: { x: ${String(x)}, y: ${String(y)}, w: ${String(w)}, h: ${String(h)} } })`
const gapped = (gap: number) => `${title("s", "Costs fell")}\n${fill("s", 150 + gap, 760 - gap)}\n${source("s", 990)}`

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
    "empty-band",
    `${title("s", "We ask for $14M")}\ninsert({ kind: "block", block: "the-ask", parent: s, box: { x: 120, y: 280, w: 1680, h: 340 } })\n${source("s", 990)}`,
    `${title("s", "We ask for $14M")}\ninsert({ kind: "block", block: "the-ask", parent: s, box: { x: 120, y: 280, w: 1680, h: 600 } })\n${source("s", 990)}`,
  ],
  [
    "squeezed-chart",
    `${title("s", "Jobs by definition")}\n${columns(50)}`,
    `${title("s", "Jobs by definition")}\n${columns(400)}`,
  ],
  ["body-gap", deck(gapped(110), gapped(110), gapped(210), gapped(110)), deck(gapped(110), gapped(110), gapped(110))],
  [
    "source-moves",
    second(`${fill("t", 260, 600)}\n${source("t", 930)}`),
    second(`${fill("t", 260, 600)}\n${source("t", 990)}`),
  ],
]

describe("findings names what a designer sees on a slide or across slides, with the fix", () => {
  it.each(cases)("names %s once, and nothing on a slide that looks close but is fine", async (code, bad, good) => {
    const faulty = await found(bad)
    const named = seen(faulty).filter((each) => each.code === code)
    expect(named, JSON.stringify(faulty)).toHaveLength(1)
    expect(named[0]!.note).toMatch(/; .+\.$/)
    const fine = await found(good)
    expect(fine).toMatchObject({ clean: true, findings: [] })
    expect(seen(fine)).toEqual([])
  })
})

const honest: readonly (readonly [string, string])[] = [
  [
    "content centred in the body",
    `${title("s", "What customers told us")}\n${fill("s", 480, 200)}\n${source("s", 990)}`,
  ],
  [
    "a divider: a title and one line under it",
    `${title("s", "Where the margin went")}\n${words("s", "Discounting, freight and mix", 220)}`,
  ],
  [
    "text beside a picture that runs the height",
    `insert({ parent: s, kind: "shape", fill: "accent2", box: { x: 1000, y: 0, w: 920, h: 1080 } })\ninsert({ parent: s, kind: "text", textStyle: "title", text: "Our stores", box: { x: 120, y: 80, w: 800, h: 70 } })\n${words("s", "Forty stores opened in 2026.\\nHalf are in the north.\\nAll of them are open late.", 280, 160, 120, 800)}`,
  ],
  [
    "an agenda placed with no box",
    `${title("s", "Agenda")}\ninsert({ kind: "block", block: "agenda", parent: s })\n${source("s", 990)}`,
  ],
  [
    "a short list placed with no box",
    `${title("s", "What we found")}\ninsert({ kind: "block", block: "takeaways", parent: s })\n${source("s", 990)}`,
  ],
  [
    "the ask given the whole body",
    `${title("s", "We ask for $14M")}\ninsert({ kind: "block", block: "the-ask", parent: s, box: { x: 120, y: 280, w: 1680, h: 680 } })\n${source("s", 990)}`,
  ],
  [
    "a callout that keeps its height on purpose",
    `${title("s", "One caveat")}\ninsert({ kind: "block", block: "callout-box", parent: s })\n${source("s", 990)}`,
  ],
  [
    "a subtitle on one slide of three",
    deck(
      `${title("s", "Revenue grew")}\n${words("s", "Group revenue by quarter, $M", 160)}\n${fill("s", 280, 640)}\n${source("s", 990)}`,
      `${title("s", "Costs fell")}\n${fill("s", 280, 640)}\n${source("s", 990)}`,
      `${title("s", "Margin held")}\n${fill("s", 280, 640)}\n${source("s", 990)}`,
    ),
  ],
  ["three slides with no gap most share", deck(gapped(70), gapped(110), gapped(150))],
  [
    "a block placed where the others are, whose own ink starts lower in its box",
    deck(
      gapped(110),
      gapped(110),
      gapped(110),
      `${title("s", "Costs fell")}\nconst g = insert({ parent: s, kind: "frame", box: { x: 120, y: 260, w: 1680, h: 640 } })\ninsert({ parent: g, kind: "shape", fill: "accent1", box: { x: 0, y: 120, w: 1680, h: 400 } })\n${source("s", 990)}`,
    ),
  ],
  [
    "a note and source in two lines ending on the usual line",
    deck(
      `${title("s", "Revenue grew")}\n${fill("s", 240, 680)}\n${source("s", 990)}`,
      `${title("s", "Costs fell")}\n${fill("s", 240, 640)}\ninsert({ parent: s, kind: "text", textStyle: "caption", text: "Note: excludes one-off items\\nSource: company filings", box: { x: 120, y: ${String(990 - 31.2)}, w: 1680, h: 70 } })`,
    ),
  ],
  ["an honest source in brackets", `${words("s", "Source: [Company 10-K filing, 2026]", 900)}`],
  [
    "code that indexes by a string",
    `${words("s", 'rows = data["to be sent"]\\nqueue["placeholder"] = rows', 400, 100)}`,
  ],
  [
    "a to-do word used as a name, and your ... here in a sentence",
    `${words("s", "We ship the TODO app in Q2.\\nYour team is here.", 400, 100)}`,
  ],
  [
    "a strip of equal steps over long words, such as a legend or a track",
    `${title("s", "Jobs by definition")}\n${fill("s", 280, 360)}\n${columns(20, 0)}`,
  ],
  [
    "TBD in a sentence and in a table cell",
    `${words("s", "The launch date is TBD until the board meets.", 400)}\ninsert({ kind: "block", block: "table", parent: s, rows: [["Market", "Date"], ["Spain", "TBD"]], box: { x: 120, y: 500 } })`,
  ],
]

const placeholders = [
  "TODO: add the Q3 numbers",
  "Margin fell to xx.x%",
  "Revenue reached $X.XM",
  "Lorem",
  "Source: ...",
  "Source: [Data source to be confirmed]",
  "Cost [insert cost]",
  "[Your logo here]",
  "Your logo here",
  "Revenue grew TODO",
]

describe("findings stays quiet on a slide that is sparse or honest on purpose", () => {
  it.each(honest)("%s", async (_, script) => {
    expect(await shapeFound(script)).toEqual([])
  })
})

describe("findings names the slide that is off, which way and how far", () => {
  it("names only the cramped slide when most slides share one gap, and tells it to move down", async () => {
    const named = await shapeFound(deck(gapped(10), gapped(90), gapped(90), gapped(90)))
    expect(named.map(({ code }) => code)).toEqual(["body-gap"])
    expect(named[0]!.note).toMatch(/^slide 1 \(.+\): .*move the body down 80 px/)
  })

  it.each(placeholders)("names %s as placeholder text with the fix in its place", async (said) => {
    const named = await shapeFound(words("s", said, 900))
    expect(named.map(({ code }) => code)).toEqual(["placeholder"])
    expect(named[0]!.note).not.toMatch(/remove|delete/)
  })
})
