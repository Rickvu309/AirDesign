import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const estimate = doom.measureWith({})
const parts = [
  ["Cloud", [12, 21, 33]],
  ["Licences", [41, 39, 36]],
]

type Answer = { readonly ok: boolean; readonly fields: Readonly<Record<string, unknown>> }
type Found = { readonly code: string; readonly node: string; readonly note: string }

async function chart() {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = async (script: string, deck?: string): Promise<Answer> => {
    session.once = `call${String((calls += 1))}`
    const answer = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return { ok: answer.ok, fields: answer.fields as Readonly<Record<string, unknown>> }
  }
  const made = (await call("createDeck({})")).fields as { deck: string; slides: string[] }
  const slide = made.slides[0]!
  const placed = await call(
    `insert({ kind: "block", block: "stacked-column", parent: "${slide}", periods: ["2022", "2023", "2024"], parts: ${JSON.stringify(parts)} })`,
    made.deck,
  )
  const root = (placed.fields as { result: string }).result as doom.NodeId
  session.once = `call${String((calls += 1))}`
  await callTool("airdesign_stop_run", { deck: made.deck, runId: placed.fields.runId }, session, host)
  const fold = () => decks.decks.get(made.deck as never)!
  const named = (name: string) =>
    [...fold().nodes.values()].find((node) => doom.isLive(node) && doom.propOf(node, "name") === name)!.id
  return {
    root,
    slide,
    header: named("Header"),
    title: named("Title"),
    call: (script: string) => call(script, made.deck),
    undo: async (runId: unknown) => {
      session.once = `call${String((calls += 1))}`
      return (await callTool("airdesign_undo_run", { deck: made.deck, runId }, session, host)).ok
    },
    linked: () => doom.isLive(fold().nodes.get(root)) && doom.propOf(fold().nodes.get(root), "origin") !== undefined,
  }
}

const unlinked = (answer: Answer) =>
  ((answer.fields.problems ?? []) as readonly Found[]).filter(({ code }) => code === "block-unlinked")

describe("an agent edit that unlinks a block", () => {
  it("names the block once, on the edit that unlinked it, with the call that puts it back", async () => {
    const block = await chart()
    const moved = await block.call(
      `move({ target: "${block.header}", parent: "${block.slide}", box: { x: 120, y: 200 } })`,
    )
    expect(moved.ok).toBe(true)
    expect(block.linked()).toBe(false)
    expect(unlinked(moved)).toEqual([
      expect.objectContaining({
        node: block.root,
        block: "stacked-column",
        note: expect.stringMatching(
          new RegExp(
            `plain layers.*update\\(\\{ target: "${block.root}", props \\}\\).*remove\\(\\{ target: "${block.root}" \\}\\).*insert\\(\\{ kind: "block", block: "stacked-column"`,
            "su",
          ),
        ),
      }),
    ])
    const later = await block.call(`update({ target: "${block.title}", opacity: 0.8 })`)
    expect(later.ok).toBe(true)
    expect(unlinked(later)).toEqual([])
    const read = await block.call(`get({ target: "${block.slide}" }).problems`)
    expect(JSON.stringify(read.fields)).not.toContain("block-unlinked")
  })

  it("names the props it can take back, so the block can be placed again as it was", async () => {
    const block = await chart()
    const moved = await block.call(
      `move({ target: "${block.header}", parent: "${block.slide}", box: { x: 120, y: 200 } })`,
    )
    const [found] = unlinked(moved) as readonly (Found & { readonly props?: Readonly<Record<string, unknown>> })[]
    expect(found?.props).toMatchObject({ periods: ["2022", "2023", "2024"], parts })
    const back = await block.call(
      `remove({ target: "${block.root}" }); insert({ kind: "block", block: "stacked-column", parent: "${block.slide}", ...${JSON.stringify(found!.props)} })`,
    )
    expect(back.ok).toBe(true)
    expect(unlinked(back)).toEqual([])
  })

  it("names only the layers whose change unlinked it, not the words kept beside it", async () => {
    const block = await chart()
    const answer = await block.call(
      `update({ target: "${block.title}", text: "Cloud passes licences" }); remove({ target: "${block.header}" }); update({ target: "${block.root}", box: { w: 1200 } })`,
    )
    expect(unlinked(answer)).toEqual([expect.objectContaining({ layers: [block.header] })])
  })

  it("names a block placed and unlinked in the same call", async () => {
    const block = await chart()
    const answer = await block.call(
      `const b = insert({ kind: "block", block: "stacked-column", parent: "${block.slide}", box: { x: 120, y: 280, w: 1254, h: 680 } }); move({ target: get({ target: b }).children[0], parent: "${block.slide}", box: { x: 100, y: 100 } })`,
    )
    expect(answer.ok).toBe(true)
    expect(unlinked(answer)).toEqual([expect.objectContaining({ block: "stacked-column", props: expect.anything() })])
  })

  it("links the block again when the agent's run is undone", async () => {
    const block = await chart()
    const moved = await block.call(
      `move({ target: "${block.header}", parent: "${block.slide}", box: { x: 120, y: 200 } })`,
    )
    expect(block.linked()).toBe(false)
    expect(await block.undo(moved.fields.runId)).toBe(true)
    expect(block.linked()).toBe(true)
  })

  it.each([
    ["a resize of the whole block", (root: string) => `update({ target: "${root}", box: { w: 1000, h: 700 } })`],
    ["a data change", (root: string) => `update({ target: "${root}", props: { focus: "Licences" } })`],
    ["a style switch", () => `variables({ style: "clinical" })`],
  ])("stays quiet on %s, which keeps the block linked", async (_name, script) => {
    const block = await chart()
    const answer = await block.call(script(block.root))
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(block.linked()).toBe(true)
    expect(unlinked(answer)).toEqual([])
  })

  it("stays quiet on a words edit inside the block, which the block keeps by hand", async () => {
    const block = await chart()
    const answer = await block.call(`update({ target: "${block.title}", text: "Cloud passes licences" })`)
    expect(answer.ok).toBe(true)
    expect(block.linked()).toBe(true)
    expect(unlinked(answer)).toEqual([])
  })

  it("stays quiet when the block is removed", async () => {
    const block = await chart()
    const answer = await block.call(`remove({ target: "${block.root}" })`)
    expect(answer.ok).toBe(true)
    expect(unlinked(answer)).toEqual([])
  })
})
