import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks, started } from "./testing/memory-decks.js"

function agent() {
  const decks = memoryDecks(started)
  const estimate = doom.measureWith({})
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "slip", mint: () => `minted${String(calls)}` }
  const execute = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return answer.fields as Record<string, unknown>
  }
  return { execute }
}

async function noteOf(script: string): Promise<unknown> {
  const { execute } = agent()
  const deck = (await execute("createDeck()")).deck as string
  const answer = await execute(script, deck)
  expect(answer.ok).toBe(false)
  return answer.note
}

describe("a script slip the trial transcripts show", () => {
  it("names the line that starts with a parenthesis and joins the line above", async () => {
    expect(await noteOf("const d = get()\n({ slides: d.slides, problems: d.problems })")).toBe(
      'Nothing landed. Line 2 starts with "(", so JavaScript reads it as a call on line 1. End line 1 with a semicolon.',
    )
    expect(await noteOf("screenshot({ target: get().slides[0] })\n({ slides: get().slides })")).toBe(
      'Nothing landed. Line 2 starts with "(", so JavaScript reads it as a call on line 1. End line 1 with a semicolon.',
    )
  })

  it("names the line that starts with a bracket and joins the line above", async () => {
    expect(await noteOf("const d = get()\n[d.slides.length, d.problems]")).toBe(
      'Nothing landed. Line 2 starts with "[", so JavaScript reads it as an index into line 1. End line 1 with a semicolon.',
    )
  })

  it("blames no semicolon when the line above cannot end a statement", async () => {
    for (const script of [
      "for (const s of get().slides) {\n  (s.nope.x)\n}\n1",
      "const a = [\n  1,\n  (get().nope.x),\n]\na",
      "const f = () =>\n  (get().nope.x)\nf()",
      "const n = 1 +\n  (get().nope.x)\nn",
      "const v = [1].concat(\n  (get().nope.x)\n)\nv",
      "const t = `one\n(${get().nope.x})`\nt",
      "const d = get(); // read\n(d.nope.x)",
      "const d = get()\nif (d)\n  (d.nope.x)\n1",
    ])
      expect(await noteOf(script)).toMatch(
        /^Nothing landed\. The script threw TypeError: cannot read property 'x' of undefined at line \d+: /,
      )
  })

  it("says a script returns its last line, not with return", async () => {
    expect(await noteOf("const d = get()\nreturn d")).toBe(
      "Nothing landed. Line 2 uses return, which works only inside a function. Make the value you want the script's last line, without return.",
    )
  })

  it("quotes the line of any other error", async () => {
    expect(await noteOf("const g = get()\ng.nodes.map((n) => n.id)")).toBe(
      "Nothing landed. The script threw TypeError: cannot read property 'map' of undefined at line 2: g.nodes.map((n) => n.id)",
    )
  })
})

describe("a join in a script that fails on another line", () => {
  const also = (line: number, text: string, reads: string) =>
    `\nLine ${String(line + 1)} also starts with "${text}", so JavaScript reads it as ${reads} line ${String(line)}. End line ${String(line)} with a semicolon.`

  it("is named beside a refused operation", async () => {
    expect(
      await noteOf(
        'const slide = insert({ kind: "slide" })\nupdate({ target: "nope:1", text: "x" })\nscreenshot({ target: slide })\n({ slide, slides: get().slides })',
      ),
    ).toBe(
      `Nothing landed. Operation 2 (update) at line 2: field target, layer nope:1. A layer or slide you named is not in the deck, or an earlier operation in this call removed it. For a move, that includes a frame above the frame you move the layer into. get() lists the ids.${also(3, "(", "a call on")}`,
    )
    expect(
      await noteOf(
        'update({ target: "s:1", source: "" })\nconst g = get({ target: "s:1" })\nconst p = get({ target: "s:1" }).problems\n[g.nodes.length, p]',
      ),
    ).toContain(also(3, "[", "an index into"))
  })

  it("is named beside an error on another line", async () => {
    expect(
      await noteOf(
        'const note = get({ find: "zzz" })[0]\nupdate({ target: note.id, box: { y: 1 } })\nscreenshot({ target: "s:1" })\n({ note })',
      ),
    ).toBe(
      `Nothing landed. The script threw TypeError: cannot read property 'id' of undefined at line 2: update({ target: note.id, box: { y: 1 } })${also(3, "(", "a call on")}`,
    )
  })
})

const correct: readonly (readonly [string, string, unknown])[] = [
  ["a method chain split over lines", "[1, 2, 3]\n  .map((n) => n * 2)\n  .join(',')", "2,4,6"],
  ["a parenthesis inside a call's arguments", "Math.max(\n  1,\n  (2 + 3),\n  4\n)", 5],
  ["an iife after a semicolon", "const a = 1;\n(() => a + 1)()", 2],
  ["an array literal in arguments", "[0, 1].concat(\n  [2, 3],\n  [4]\n).length", 5],
  ["a template literal with a bracket line", "const t = `one\n[two]\n(three)`\nt.length", 17],
  ["a comment between the two lines", "const a = 1\n// then\n;(a)", 1],
  ["a block comment above", "const a = 1 /* x */;\n(a)", 1],
  ["a swap after a semicolon", "let a = 1, b = 2;\n[a, b] = [b, a];\n[a, b]", [2, 1]],
  ["an arrow body on the next line", "const f = (x) =>\n  (x + 1);\nf(1)", 2],
  ["a ternary over lines", "const v = true\n  ? (1)\n  : (2);\nv", 1],
  ["an object in parentheses after a semicolon", "const x = 1;\n({ x })", { x: 1 }],
  ["a paren line under an if", "let n = 0\nif (true)\n  (n = 5)\nn", 5],
  ["a paren line inside a block", "let n = 0\nif (true) {\n  (n = 6)\n}\nn", 6],
  ["an operator at the end of the line above", "const n = 1 +\n  (2)\nn", 3],
  ["a spread array over lines", "Math.min(...[\n  3,\n  1\n])", 1],
  ["a string with a newline escape and a bracket", "const s = 'a\\n[b]'\ns.length", 5],
  ["a backtick line after an operator", "const t = 'a' +\n  `b`\nt", "ab"],
  ["an array literal assigned over lines", "const list = [\n  1,\n  2\n]\nlist.length", 2],
  ["statements that need no semicolon", "const a = 1\nconst b = 2\na + b", 3],
  ["a chain on the deck's own read", "get().slides\n  .map((id) => id)\n  .length", 1],
]

describe("a script that is correct today", () => {
  it.each(correct)("runs the same with %s", async (_name, script, result) => {
    const { execute } = agent()
    const deck = (await execute("createDeck()")).deck as string
    const answer = await execute(script, deck)
    expect(answer.ok, JSON.stringify(answer).slice(0, 300)).toBe(true)
    expect(answer.result).toEqual(result)
  })

  it.each(correct)("names no join when it later fails, with %s", async (_name, script) => {
    const { execute } = agent()
    const deck = (await execute("createDeck()")).deck as string
    const answer = await execute(`${script};\nget().nope.x`, deck)
    expect(answer.ok).toBe(false)
    expect(answer.note).toMatch(
      /^Nothing landed\. The script threw TypeError: cannot read property 'x' of undefined at line \d+: get\(\)\.nope\.x$/,
    )
  })

  it("is not rewritten with a semicolon and run again", async () => {
    const { execute } = agent()
    const deck = (await execute("createDeck()")).deck as string
    const answer = await execute("const d = get()\n({ slides: d.slides })", deck)
    expect(answer.ok).toBe(false)
  })

  it("names a line that starts with a backtick", async () => {
    expect(await noteOf("const d = get()\n`${d.slides}`")).toBe(
      'Nothing landed. Line 2 starts with "`", so JavaScript reads it as a tagged template on line 1. End line 1 with a semicolon.',
    )
  })
})
