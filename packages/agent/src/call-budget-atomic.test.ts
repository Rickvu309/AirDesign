import * as doom from "@airdesign/doom"
import { block, formats, placementRules, startRules, style } from "@airdesign/taste"
import { expect, it, vi } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

vi.mock("./budget.js", async (original) => ({
  ...(await original<typeof import("./budget.js")>()),
  callDrawing: { stretchMs: 1, callMs: 60_000 },
}))

const { theme } = style("consulting")!
const { size } = formats[0]!
let minted = 0
const mint = () => doom.nodeId(`s:${String((minted += 1))}`)

function started() {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [
      {
        children: [
          {
            type: "shape",
            name: "Note",
            props: {
              box: { x: 80, y: 60, w: 400, h: 60, rotation: 0, flipH: false, flipV: false },
              text: doom.textFromMarkdown("Kept", "body"),
            },
          },
        ],
      },
    ],
  })
  const slide = grown.slides[0]!
  const made = doom.intentWrites(
    grown.doom,
    ["bump-chart", "column", "bar"].map((name, at) => ({
      op: "paste" as const,
      parent: slide,
      piece: block(name, {}, { theme, size, room: { w: 560, h: 420 } }),
      box: { x: 80 + at * 600, y: 200 },
    })),
    { mint, placement: placementRules, starts: startRules },
  )
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  return made.after
}

function agent(during?: (host: ReturnType<typeof memoryDecks>) => Promise<unknown>) {
  const start = started()
  const host = memoryDecks(() => start)
  let calls = 0
  const session: Session = { agent: "budget", mint: () => `budget-${String(++calls)}` }
  const open = host.open
  const watched = {
    ...host,
    open: async (...args: Parameters<typeof open>) => {
      const opened = await open(...args)
      if (during !== undefined) setImmediate(() => void during(host))
      return opened
    },
  }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, watched)
  }
  return {
    host,
    execute: (script: string, deck?: unknown) =>
      call("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }),
    undo: (deck: unknown, runId: unknown) => call("airdesign_undo_run", { deck, runId }),
    saved: () => [...host.decks.values()][0]!,
  }
}

it("lands nothing when one operation passes the call's budget, keeping the deck and its runs as they were", async () => {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
  const before = by.saved()
  const answer = await by.execute(
    'const s = get().slides[0]\ninsert({ kind: "text", parent: s, text: "New", box: { x: 80, y: 900, w: 400, h: 60 } })\ninsert({ kind: "block", block: "bump-chart", parent: s })',
    deck,
  )
  expect(answer.fields).toMatchObject({ ok: false })
  expect(String(answer.fields.note)).toContain("would hold the shared server too long")
  expect(by.saved()).toBe(before)
  expect([...by.saved().runs.keys()]).toEqual([...before.runs.keys()])
})

it("restyles block by block with the thread handed back between them, landing as one undo step beside a tab's edit", async () => {
  const tabShape = doom.nodeId("tab:1")
  const by = agent(async (host) => {
    const [deck, fold] = [...host.decks.entries()][0]!
    const slide = doom.slidesOf(fold)[0]!.id
    return host.edit(deck, {
      once: "tab-shape",
      author: { kind: "person", id: "tab" },
      writes: [
        { node: tabShape, prop: "type", value: "shape" },
        { node: tabShape, prop: "parent", value: { id: slide, at: doom.orderKeyBetween(null, null) } },
        {
          node: tabShape,
          prop: "box",
          value: { x: 40, y: 40, w: 100, h: 100, rotation: 0, flipH: false, flipV: false },
        },
      ],
    })
  })
  const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
  const before = by.saved()
  const blocks = [...before.nodes.values()].filter((node) => doom.propOf(node, "origin") !== undefined)
  const answer = await by.execute("variables({ size: { w: 1440, h: 1080 } })", deck)
  expect(answer.fields, String(answer.fields.note)).toMatchObject({ ok: true })
  const after = by.saved()
  expect(after.nodes.has(tabShape)).toBe(true)
  expect(
    blocks.every((node) => !doom.sameValue(doom.propOf(after.nodes.get(node.id), "box"), doom.propOf(node, "box"))),
  ).toBe(true)
  const run = await by.host.run(deck as never, String(answer.fields.runId))
  expect(run.ok && run.edits).toHaveLength(1)
  const undone = await by.undo(deck, answer.fields.runId)
  expect(undone.fields, String(undone.fields.note)).toMatchObject({ ok: true })
  expect(by.saved().nodes.has(tabShape)).toBe(true)
  expect(doom.deckOf(by.saved()).size).toEqual(doom.deckOf(before).size)
})
