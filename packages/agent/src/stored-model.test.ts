import { createHash } from "node:crypto"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

function ringObj(tube: number): string {
  const around = 48
  const across = 16
  const lines = ["o Ring"]
  for (let i = 0; i < around; i++)
    for (let j = 0; j < across; j++) {
      const u = (2 * Math.PI * i) / around
      const v = (2 * Math.PI * j) / across
      const r = 20 + tube * Math.cos(v)
      lines.push(`v ${(r * Math.cos(u)).toFixed(4)} ${(r * Math.sin(u)).toFixed(4)} ${(tube * Math.sin(v)).toFixed(4)}`)
    }
  for (let i = 0; i < around; i++)
    for (let j = 0; j < across; j++) {
      const at = (a: number, b: number) => 1 + (a % around) * across + (b % across)
      lines.push(`f ${at(i, j)} ${at(i + 1, j)} ${at(i + 1, j + 1)} ${at(i, j + 1)}`)
    }
  return btoa(lines.join("\n"))
}

type Shape = { readonly kind: string; readonly data?: string; readonly stored?: string }
type Part = { readonly name: string; readonly shape: Shape }

function setup() {
  const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  let calls = 0
  const session: Session = { agent: "stored", mint: () => `stored-${String(++calls)}` }
  const call = (args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool("airdesign_execute", args, session, host)
  }
  const figures = (deck: string) =>
    [...host.decks.get(deck as never)!.nodes.values()].filter((node) => doom.propOf(node, "origin")?.block === "figure")
  const partsOf = (node: doom.Node) => doom.propOf(node, "origin")!.props.parts as readonly Part[]
  const models = (deck: string) =>
    [...(host.media.get(deck as never) ?? [])].filter(([, bytes]) => doom.mediaTypeOf(bytes) === null)
  return { host, call, figures, partsOf, models }
}

it(
  "stores an imported model once in the deck's media, so three slides reuse it by its digest",
  { timeout: scriptLimits.ms * 6 },
  async () => {
    const { call, figures, partsOf, models } = setup()
    const data = ringObj(5)
    const made = await call({
      script: `createDeck(); const model = importModel({ data: ${JSON.stringify(data)} })
insert({ kind: "block", block: "figure", parent: get().slides[0], studio: model.studio, parts: model.parts })`,
    })
    expect(made.ok, JSON.stringify(made.fields).slice(0, 400)).toBe(true)
    const { deck, result: first } = made.fields as { deck: string; result: doom.NodeId }
    const held = models(deck)
    expect(held).toHaveLength(1)
    const [sha256, bytes] = held[0]!
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(sha256)
    expect(partsOf(figures(deck)[0]!).map((part) => part.shape)).toEqual([{ kind: "mesh", stored: sha256 }])
    expect(JSON.stringify(doom.propOf(figures(deck)[0]!, "origin")!.props).length).toBeLessThan(1200)

    const reused = await call({
      deck,
      script: `const figure = get({ target: ${JSON.stringify(first)} })
const two = insert({ kind: "slide" }); const three = insert({ kind: "slide" })
for (const slide of [two, three]) insert({ kind: "block", block: "figure", parent: slide, studio: figure.origin.props.studio, parts: figure.origin.props.parts })`,
    })
    expect(reused.ok, JSON.stringify(reused.fields).slice(0, 400)).toBe(true)
    expect(figures(deck)).toHaveLength(3)
    expect(new Set(figures(deck).flatMap((node) => partsOf(node).map((part) => part.shape.stored)))).toEqual(
      new Set([sha256]),
    )
    expect(models(deck)).toHaveLength(1)
  },
)

const blockObj = (size: number) => {
  const corners = [0, 1].flatMap((z) =>
    [0, 1].flatMap((y) => [0, 1].map((x) => `v ${String(x * size)} ${String(y * size)} ${String(z * size)}`)),
  )
  const faces = ["f 1 3 4 2", "f 5 6 8 7", "f 1 2 6 5", "f 3 7 8 4", "f 1 5 7 3", "f 2 4 8 6"]
  return btoa(["o Block", ...corners, ...faces].join("\n"))
}

it(
  "loads a deck's stored model before a script, so a later call turns the figure",
  { timeout: scriptLimits.ms * 4 },
  async () => {
    const { host, call, figures, partsOf } = setup()
    const made = await call({
      script: `createDeck(); const model = importModel({ data: ${JSON.stringify(blockObj(7))} })
insert({ kind: "block", block: "figure", parent: get().slides[0], studio: model.studio, parts: model.parts })`,
    })
    expect(made.ok, JSON.stringify(made.fields).slice(0, 400)).toBe(true)
    const { deck, result: figure } = made.fields as { deck: string; result: doom.NodeId }
    const id = deck as never
    const node = figures(deck)[0]!
    const origin = doom.propOf(node, "origin")!
    const bytes = Uint8Array.from(Buffer.from(partsOf(node)[0]!.shape.data!, "base64"))
    const sha256 = createHash("sha256").update(bytes).digest("hex")
    const parts = partsOf(node).map((part) => ({ ...part, shape: { kind: "mesh", stored: sha256 } }))
    const fold = host.decks.get(id)!
    const nodes = new Map(fold.nodes)
    nodes.set(node.id, { ...node, origin: { ...origin, props: { ...origin.props, parts } } } as doom.Node)
    host.decks.set(id, { ...fold, nodes })
    host.media.set(id, new Map([[sha256, bytes]]))

    const picture = () => JSON.stringify(figures(deck)[0])
    const before = picture()
    const turned = await call({
      deck,
      script: `update({ target: ${JSON.stringify(figure)}, props: { camera: { azimuth: 70, elevation: 30 } } })`,
    })
    expect(turned.ok, JSON.stringify(turned.fields).slice(0, 400)).toBe(true)
    expect(picture()).not.toBe(before)
    expect(partsOf(figures(deck)[0]!)[0]!.shape).toEqual({ kind: "mesh", stored: sha256 })
  },
)

it("refuses a stored model the deck does not hold, and names the fix", { timeout: scriptLimits.ms * 4 }, async () => {
  const { call } = setup()
  const made = await call({ script: "createDeck()" })
  const { deck } = made.fields as { deck: string }
  const missing = "c".repeat(64)
  const parts = JSON.stringify([{ name: "Block", material: "Plastic", shape: { kind: "mesh", stored: missing } }])
  const inserted = await call({
    deck,
    script: `insert({ kind: "block", block: "figure", parent: get().slides[0], studio: { materials: [{ name: "Plastic", finish: "steel" }] }, parts: ${parts} })`,
  })
  expect(inserted.ok).toBe(false)
  expect(JSON.stringify(inserted.fields)).toContain(
    "figure: Block: this deck holds no stored model cccccccc. Copy the parts of a figure in this deck, or give the mesh as data from importModel",
  )
})

it("keeps a small mesh inline, as before", { timeout: scriptLimits.ms * 4 }, async () => {
  const { call, figures, partsOf, models } = setup()
  const data = blockObj(4)
  const made = await call({
    script: `createDeck(); const model = importModel({ data: ${JSON.stringify(data)} })
insert({ kind: "block", block: "figure", parent: get().slides[0], studio: model.studio, parts: model.parts })`,
  })
  expect(made.ok, JSON.stringify(made.fields).slice(0, 400)).toBe(true)
  const { deck } = made.fields as { deck: string }
  expect(partsOf(figures(deck)[0]!)[0]!.shape.data).toEqual(expect.any(String))
  expect(models(deck)).toEqual([])
})

it(
  "undoes and redoes an agent's run that placed a stored model, and the deck keeps the model for the redo",
  { timeout: scriptLimits.ms * 6 },
  async () => {
    const { host, call, figures, partsOf, models } = setup()
    const made = await call({ script: "createDeck()" })
    const { deck } = made.fields as { deck: string }
    const tool = (name: string, args: Record<string, unknown>, once: string) =>
      callTool(name, args, { agent: "stored", once, mint: () => `${once}-id` }, host)
    await tool("airdesign_stop_run", { deck, runId: made.fields.runId }, "stop")
    const placed = await call({
      deck,
      script: `const model = importModel({ data: ${JSON.stringify(ringObj(4))} })
insert({ kind: "block", block: "figure", parent: get().slides[0], studio: model.studio, parts: model.parts })`,
    })
    expect(placed.ok, JSON.stringify(placed.fields).slice(0, 400)).toBe(true)
    const [sha256] = models(deck)[0]!
    const runId = placed.fields.runId
    const undone = await tool("airdesign_undo_run", { deck, runId }, "undo")
    expect(undone.ok, JSON.stringify(undone.fields).slice(0, 400)).toBe(true)
    expect(figures(deck)).toHaveLength(0)
    const redone = await tool("airdesign_undo_run", { deck, runId, redo: true }, "redo")
    expect(redone.ok, JSON.stringify(redone.fields).slice(0, 400)).toBe(true)
    expect(partsOf(figures(deck)[0]!).map((part) => part.shape)).toEqual([{ kind: "mesh", stored: sha256 }])
    expect(models(deck).map(([name]) => name)).toEqual([sha256])
  },
)
