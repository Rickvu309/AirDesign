import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "../budget.js"
import { callTool, type DeckHost, type Session } from "../index.js"
import { memoryDecks } from "../testing/memory-decks.js"

function agent() {
  const theme = styles.find((style) => style.id === "consulting")!.theme
  const decks = memoryDecks(() => doom.doomFromTree({ theme, slides: [{ children: [] }] }).doom)
  const host: DeckHost = {
    ...decks,
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  }
  let calls = 0
  const session: Session = { agent: "findings", mint: () => `m${String(calls)}` }
  return async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return fields as Record<string, any>
  }
}

describe("findings on a block before it is placed", () => {
  it("refuses what insert refuses for the same block and box: a box under the block's least size, or an icon that does not exist", async () => {
    const run = agent()
    const { deck, slides } = await run("createDeck()")
    for (const asked of [
      `{ kind: "block", block: "rag-pipeline", box: { x: 0, y: 0, w: 300, h: 200 } }`,
      `{ kind: "block", block: "icon-grid", items: [{ label: "Fast", icon: "no-such-icon" }, { label: "Safe", icon: "shield" }, { label: "Open", icon: "unlock" }] }`,
    ]) {
      const placing = await run(`insert({ parent: "${String(slides[0])}", ...${asked} })`, deck)
      expect(placing).toMatchObject({ ok: false })
      const tried = await run(`findings(${asked})`, deck)
      expect(tried.result).toMatchObject({ clean: false, findings: [], refuses: { field: placing.field } })
    }
  })
})

describe("findings on a figure", () => {
  const studs = [-40, 40].flatMap((x) =>
    [-25, 25].map((y) => ({
      name: `Stud ${String(x)} ${String(y)}`,
      kind: "cylinder",
      tone: "base",
      at: [x, y, 6],
      radius: 3,
      height: 2,
    })),
  )
  const parts = (lift: number) => [
    { name: "Plate", kind: "box", tone: "base", at: [-50, -30, 0], size: [100, 60, 6] },
    ...studs,
    { name: "Block", kind: "box", tone: "structure", at: [-20, -15, 6], size: [40, 30, 20] },
    { name: "Cap", kind: "cylinder", tone: "lit", at: [0, 0, 26 + lift], radius: 10, height: 4 },
    { name: "Cap ring", kind: "ring", on: "Cap", tone: "base", at: [0, 0, 30 + lift], radius: 7 },
    { name: "Post", kind: "cylinder", tone: "structure", at: [30, 0, 6], radius: 4, height: 16 },
    {
      name: "Scale",
      kind: "ticks",
      on: "Plate",
      tone: "base",
      at: [-45, -28, 6],
      axis: "x",
      length: 40,
      every: 4,
      mark: 2,
    },
  ]
  const pinned = JSON.stringify([{ on: "Plate", label: "Base plate" }])
  const figureFindings = (found: Record<string, any>) =>
    (found.result.findings as { code: string; note: string }[]).filter(({ code }) => code.startsWith("figure-"))

  it("names a part that floats by a hair in the insert's problems, get and findings, with the move that seats it, and is clean once the agent makes that move", async () => {
    const run = agent()
    const { deck, slides } = await run("createDeck()")
    const placed = await run(
      `insert({ kind: "block", block: "figure", parent: "${String(slides[0])}", parts: ${JSON.stringify(parts(0.5))}, pins: ${pinned} })`,
      deck,
    )
    expect(placed).toMatchObject({ ok: true })
    expect((placed.problems as { code: string }[]).map(({ code }) => code)).toEqual(["figure-hairline-gap"])
    const read = await run(`get({ target: ${JSON.stringify(placed.result)} }).problems`, deck)
    expect((read.result as { code: string }[]).map(({ code }) => code)).toEqual(["figure-hairline-gap"])
    const [first, ...rest] = figureFindings(await run("findings()", deck))
    expect(rest).toEqual([])
    expect(first!.code).toBe("figure-hairline-gap")
    expect(first!.note).toContain(
      `"Cap" floats 0.5 above "Block", a gap too thin to mean anything, so it reads as a mistake. Move "Cap" down by 0.5 (subtract 0.5 from the z of its at in the figure's parts), with the detail "Cap ring" on it, so it rests on "Block".`,
    )
    const updated = await run(
      `update({ target: ${JSON.stringify(placed.result)}, props: { parts: ${JSON.stringify(parts(0))} } })`,
      deck,
    )
    expect(updated).toMatchObject({ ok: true })
    expect(figureFindings(await run("findings()", deck))).toEqual([])
  })

  it("checks a figure drawn apart before it is placed", async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const found = await run(
      `findings({ kind: "block", block: "figure", parts: ${JSON.stringify(parts(0.5))}, pins: ${pinned} })`,
      deck,
    )
    expect(figureFindings(found).map(({ code }) => code)).toEqual(["figure-hairline-gap"])
  })

  it("checks a studio dial and places it in the same call", { timeout: scriptLimits.ms }, async () => {
    const run = agent()
    const { deck } = await run("createDeck()")
    const dial = {
      kind: "block",
      block: "figure",
      studio: {
        materials: [
          { name: "Brass", finish: "brass" },
          { name: "Crystal", finish: "glass" },
        ],
      },
      parts: [
        { name: "Face", material: "Brass", shape: { kind: "cylinder", radius: 10, height: 2 } },
        { name: "Lens", material: "Crystal", shape: { kind: "sphere", radius: 10 } },
      ],
    }
    const answer = await run(
      `const dial=${JSON.stringify(dial)};
      const report=findings(dial);
      const target=insert({...dial,parent:get().slides[0]});
      [report.checked,get({target}).origin.props.parts.length]`,
      deck,
    )
    expect(answer).toMatchObject({
      ok: true,
      result: [expect.stringContaining("figure, drawn apart"), 2],
      problems: [],
    })
  })
})
