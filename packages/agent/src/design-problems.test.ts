import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const estimate = doom.measureWith({})

function agent() {
  const host = {
    ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Cover", children: [] }] }).doom),
    measure: async () => ({ measure: estimate, missing: new Map() }),
  }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  return (op: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return callTool(names[op] ?? op, args, session, host)
  }
}

type Found = { readonly code: string; readonly node: string; readonly note: string }

async function built(script: string) {
  const call = agent()
  const { deck } = (await call("execute", { script: "createDeck()" })).fields as { deck: string }
  const answer = await call("execute", { deck, script })
  if (String(answer.fields.note).includes("Nothing landed")) throw new Error(String(answer.fields.note))
  return answer.fields as {
    problems: readonly Found[]
    advice?: readonly Found[]
    look?: readonly string[]
    note: string
    result?: unknown
  }
}

const codes = (problems: readonly Found[]) => problems.map(({ code }) => code)
const title = (words: string) =>
  `insert({ parent: s, kind: "text", textStyle: "title", text: ${JSON.stringify(words)} })`

describe("design problems and advice an agent sees in each answer, so it can finish a slide without a picture", () => {
  it("names an empty band at the bottom of the body and where it is, so a block can take that free area", async () => {
    const answer = await built(`const s = insert({ kind: "slide" })
${title("Enterprise drove most of the growth")}
insert({ parent: s, kind: "text", textStyle: "body", text: "Enterprise grew 22%", box: { x: 120, y: 280, w: 1680, h: 60 } })
s`)
    expect(codes(answer.problems)).toEqual([])
    const band = answer.advice?.find(({ code }) => code === "empty-band")
    expect(band?.note).toMatch(/the bottom \d+ px of the body \(\d+%\) is empty/)
    expect(band?.note).toContain("a block inserted without a box takes the free")
  })

  it("names an empty band at the right of the body when the exhibit stops at half its width", async () => {
    const answer = await built(`const s = insert({ kind: "slide" })
${title("Enterprise drove most of the growth")}
insert({ parent: s, kind: "shape", shape: "rect", fill: "accent1", box: { x: 120, y: 280, w: 800, h: 680 } })
s`)
    expect(answer.advice?.find(({ code }) => code === "empty-band")?.note).toMatch(/the body's right \d+ px/)
  })

  it("passes a slide whose exhibit fills the body, and leaves the cover alone", async () => {
    const answer = await built(`const s = insert({ kind: "slide" })
${title("Enterprise drove most of the growth")}
insert({ parent: s, kind: "shape", shape: "rect", fill: "accent1", box: { x: 120, y: 280, w: 1680, h: 680 } })
s`)
    expect(codes(answer.problems)).toEqual([])
    expect(answer.advice).toBeUndefined()
    expect(answer.note).toContain("Layout clear")
  })

  it("names a content slide with no title layer", async () => {
    const answer = await built(`const s = insert({ kind: "slide" })
insert({ parent: s, kind: "shape", shape: "rect", fill: "accent1", box: { x: 120, y: 280, w: 1680, h: 680 } })
s`)
    expect(answer.advice?.find(({ code }) => code === "no-title")?.note).toContain("this slide has no title")
  })

  it("names a title over 15 words", async () => {
    const answer = await built(`const s = insert({ kind: "slide" })
${title("Enterprise revenue drove most of the growth this quarter while the small business segment stayed almost flat year on year")}
insert({ parent: s, kind: "shape", shape: "rect", fill: "accent1", box: { x: 120, y: 280, w: 1680, h: 680 } })
s`)
    expect(answer.advice?.find(({ code }) => code === "title-long")?.note).toMatch(/the title runs 20 words/)
  })

  it("names a chart block with figures and no source or focus", async () => {
    const answer = await built(`const s = insert({ kind: "slide" })
${title("Enterprise drove most of the growth")}
insert({ parent: s, kind: "block", block: "bar", rows: [["Enterprise", 22.4], ["Mid-market", 13.7], ["SMB", 1.3]] })
s`)
    expect(codes(answer.advice ?? [])).toEqual(expect.arrayContaining(["no-source", "no-focus"]))
  })

  it("keeps the sample's title and subtitle off a chart block given its own rows and no title", async () => {
    const answer = await built(`const s = insert({ kind: "slide" })
${title("Enterprise drove most of the growth")}
insert({ parent: s, kind: "block", block: "bar", rows: [["Enterprise", 22.4], ["Mid-market", 13.7], ["SMB", 1.3]] })
get({ target: s }).nodes.filter((n) => n.kind === "text").map((n) => n.text).join(" | ")`)
    expect(answer.result).toContain("Enterprise")
    expect(answer.result).not.toContain("Germany")
    expect(answer.result).not.toContain("Group revenue by market")
  })

  it("lands new rows on a sample block whose focus they leave out, and keeps its title for a hand edit", async () => {
    const answer = await built(`const s = insert({ kind: "slide" })
${title("Enterprise drove most of the growth")}
const chart = insert({ parent: s, kind: "block", block: "bar" })
update({ target: chart, props: { rows: [["Enterprise", 22.4], ["Mid-market", 13.7], ["SMB", 1.3]] } })
get({ target: s }).nodes.filter((n) => n.kind === "text").map((n) => n.text).join(" | ")`)
    expect(answer.result).toContain("Mid-market")
    expect(answer.result).toContain("Germany brings in the most revenue")
  })

  it("gives one look line per touched slide: the reading order, the focal layer and how much of the body is used", async () => {
    const answer = await built(`const s = insert({ kind: "slide" })
${title("Enterprise drove most of the growth")}
insert({ parent: s, kind: "shape", shape: "rect", fill: "accent1", name: "Chart", box: { x: 120, y: 280, w: 1680, h: 500 } })
insert({ parent: s, kind: "text", textStyle: "body", text: "Enterprise grew 22%", box: { x: 120, y: 820, w: 1680, h: 60 } })
s`)
    expect(answer.look).toHaveLength(1)
    expect(answer.look?.[0]).toMatch(
      /^\S+: title → shape "Chart" \(\d+%, focal\) → text "Enterprise grew 22%" \(\d+%\); body \d+% used$/,
    )
  })
})

describe("deck problems in a whole-deck read", () => {
  it("names a deck over eight slides and two slides with one title, with a look line per slide", async () => {
    const slides = Array.from(
      { length: 9 },
      (_, at) => `const s${String(at)} = insert({ kind: "slide" })
insert({ parent: s${String(at)}, kind: "text", textStyle: "title", text: ${JSON.stringify(at === 8 ? "Claim 1" : `Claim ${String(at)}`)} })`,
    ).join("\n")
    const answer = await built(`${slides}
get()`)
    const deck = answer.result as { problems: readonly Found[]; advice: readonly Found[]; look: readonly string[] }
    expect(codes(deck.problems)).toEqual([])
    expect(codes(deck.advice)).toEqual(expect.arrayContaining(["deck-length", "title-duplicate"]))
    expect(deck.look.length).toBeGreaterThanOrEqual(9)
  })
})
