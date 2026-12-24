import { createHash } from "node:crypto"
import * as doom from "@airdesign/doom"
import { embeddedPngArt, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const eye = `studio: { materials: [{ name: "Metal", color: "${testTheme.colors.accent1}", metalness: 0.8 }] },
parts: [{ name: "Collar", material: "Metal", shape: { kind: "cylinder", radius: 6, bore: 2, height: 3, bevel: 0.35 } }]`
const place = `insert({ kind: "block", block: "figure", parent: get().slides[0], ${eye}, camera: { azimuth: 32, elevation: 20 } })`
const timeout = scriptLimits.ms * 6

function setup(keeps = true) {
  const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  const sent: doom.Edit[] = []
  const seen = {
    ...host,
    models: keeps ? host.models! : { ...host.models!, keep: async () => undefined },
    edit: async (deck: Parameters<typeof host.edit>[0], edit: Parameters<typeof host.edit>[1]) => {
      sent.push(edit as doom.Edit)
      return host.edit(deck, edit)
    },
  }
  let calls = 0
  const tool = async (name: string, args: Record<string, unknown>) => {
    calls += 1
    const once = `call-${String(calls)}`
    const answer = await callTool(name, args, { agent: "stored", once, mint: () => `${once}-id` }, seen)
    expect(answer.ok, JSON.stringify(answer.fields).slice(0, 400)).toBe(true)
    return answer.fields
  }
  const run = (script: string, deck?: string) =>
    tool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) })
  const pictures = (deck: string) =>
    [...host.decks.get(deck as never)!.nodes.values()].flatMap((node) =>
      doom.propOf(node, "name") === "Model" && doom.onDeck(host.decks.get(deck as never)!.nodes, node.id)
        ? (doom.propOf(node, "fills") ?? []).flatMap((paint) => (paint.kind === "image" ? [paint.asset] : []))
        : [],
    )
  const media = (deck: string) => host.media.get(deck as never) ?? new Map<string, Uint8Array>()
  return { host, sent, tool, run, pictures, media }
}

const lastBytes = (sent: readonly doom.Edit[]) => JSON.stringify(sent.at(-1)).length

it(
  "stores a new and a turned figure's picture as a file, and leaves it alone when only the size changes",
  { timeout },
  async () => {
    const { sent, run, pictures, media } = setup()
    const { deck, result } = (await run(`createDeck(); ${place}`)) as { deck: string; result: string }
    const [first] = pictures(deck)
    const bytes = media(deck).get(first!)!
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(first)
    expect(doom.mediaTypeOf(bytes)).toBe("image/png")
    expect(lastBytes(sent)).toBeLessThan(20_000)

    await run(`update({ target: "${result}", props: { camera: { azimuth: 70, elevation: 30 } } })`, deck)
    const [turned] = pictures(deck)
    expect(turned).not.toBe(first)
    expect([...media(deck).keys()]).toEqual([first, turned])
    expect(lastBytes(sent)).toBeLessThan(20_000)

    await run(`update({ target: "${result}", box: { w: 620, h: 420 } })`, deck)
    expect(pictures(deck)).toEqual([turned])
    expect(
      sent.at(-1)!.writes.some((write) => write.prop === "fills" && JSON.stringify(write.value).includes("image")),
    ).toBe(false)
    expect(media(deck).size).toBe(2)
  },
)

it("brings a run's picture back by its file on undo and redo, and a copied slide shares it", { timeout }, async () => {
  const { run, tool, pictures, media } = setup()
  const { deck } = (await run("createDeck()")) as { deck: string }
  const { result, runId } = (await run(place, deck)) as { result: string; runId: string }
  const before = pictures(deck)
  await tool("airdesign_stop_run", { deck, runId })
  const turned = await run(`update({ target: "${result}", props: { camera: { azimuth: 70, elevation: 30 } } })`, deck)
  const after = pictures(deck)
  await tool("airdesign_undo_run", { deck, runId: turned.runId })
  expect(pictures(deck)).toEqual(before)
  await tool("airdesign_undo_run", { deck, runId: turned.runId, redo: true })
  expect(pictures(deck)).toEqual(after)
  await run("copy({ target: get().slides[0] })", deck)
  expect(pictures(deck)).toEqual([...after, ...after])
  expect([...media(deck).keys()]).toEqual([...before, ...after])
})

it("keeps the picture in the layer when the store takes no file, so a figure is never lost", { timeout }, async () => {
  const { run, pictures } = setup(false)
  const { deck } = (await run(`createDeck(); ${place}`)) as { deck: string }
  expect(doom.embeddedPng(pictures(deck)[0]!)).not.toBeNull()
})

it(
  "turns a figure saved with its picture as text, and never offers a figure's picture as one to reuse",
  { timeout },
  async () => {
    const { host, run, pictures, media } = setup()
    const { deck, result } = (await run(`createDeck(); ${place}`)) as { deck: string; result: string }
    const fold = host.decks.get(deck as never)!
    const model = [...fold.nodes.values()].find((node) => doom.propOf(node, "name") === "Model")!
    const older = { ...model, fills: [{ kind: "image", fit: "fill", asset: embeddedPngArt }] } as unknown as doom.Node
    host.decks.set(deck as never, { ...fold, nodes: new Map([...fold.nodes, [model.id, older]]) })
    expect(pictures(deck)).toEqual([embeddedPngArt])
    await run(`update({ target: "${result}", props: { camera: { azimuth: 70, elevation: 30 } } })`, deck)
    expect(media(deck).has(pictures(deck)[0]!)).toBe(true)
    expect((await tool0(host, deck)).pictures).toEqual([])
  },
)

const tool0 = async (host: ReturnType<typeof memoryDecks>, deck: string) =>
  (
    await callTool(
      "airdesign_execute",
      { deck, script: "get()" },
      { agent: "stored", once: "read", mint: () => "read" },
      host,
    )
  ).fields.result as { pictures: unknown }
