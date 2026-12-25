import { type PhotoRecipe, storedPicture, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createDoomDeck, openDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { describe, expect, it, vi } from "vitest"
import type { PhotoAsk } from "./photo-ask"
import { withCut, withErased, withLight, without, withTurn } from "./photo-changes"

vi.mock("@/components/ui/toast", () => ({ toast: { refusal: () => undefined, dismiss: () => undefined } }))

const { intentWrites, toldDeck } = await import("../deck-session/index")
const { openPhotoDesk } = await import("./photo-desk")
const { imageOn } = await import("./photo-on")

const hash = (from: number) => storedPicture(from.toString(16).padStart(64, "0"))
const original = hash(1)
const other = hash(2)

type Answer = Awaited<ReturnType<PhotoAsk["bake"]>>
type Call = {
  readonly from: StoredPicture
  readonly recipe: PhotoRecipe
  readonly signal: AbortSignal
  readonly answer: (given?: Answer) => Promise<void>
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve))

const picture = (name: string, asset: string): doom.TreeNode => ({
  type: "shape",
  name,
  props: {
    box: { x: 100, y: 100, w: 600, h: 400, rotation: 0, flipH: false, flipV: false },
    fills: [{ kind: "image", asset, fit: "fill" }],
  },
})

async function desk() {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [{ children: [picture("House shadow", other), picture("House", original), picture("Tree", other)] }],
  })
  const remote = memoryDoomRemote(grown.edit)
  const opened = await createDoomDeck(remote, "deck", { storage: memoryStorage() })
  if (!opened.ok) throw new Error("the deck did not open")
  const client = toldDeck(opened.deck)
  const calls: Call[] = []
  const recipes = new Map<StoredPicture, { original: StoredPicture; recipe: PhotoRecipe }>()
  const refused = vi.fn()
  let clock = 0
  const pauses: number[] = []
  const ask: PhotoAsk = {
    recipe: async (asset) => ({ ok: true, ...(recipes.get(asset) ?? { original: asset, recipe: {} }) }),
    bake: (from, recipe, signal) =>
      new Promise((resolve) => {
        const first = recipes.get(from)?.original ?? from
        const asset = Object.keys(recipe).length === 0 ? first : hash(100 + calls.length)
        calls.push({
          from,
          recipe,
          signal,
          answer: async (given = { ok: true, asset }) => {
            if (given.ok && given.asset !== first) recipes.set(given.asset, { original: first, recipe })
            resolve(given)
            await settle()
          },
        })
      }),
  }
  const photos = openPhotoDesk({
    client,
    ask,
    show: async () => undefined,
    landing: () => undefined,
    upload: async () => undefined,
    refused,
    now: () => clock,
    pause: async (ms) => {
      pauses.push(ms)
      clock += ms
    },
  })
  const node = grown.ids.House!
  const tree = grown.ids.Tree!
  const shown = () => imageOn(client.view(), node)?.asset
  return { remote, client, photos, calls, refused, node, tree, shown, pauses }
}

const light = { part: "light", apply: withLight(100) } as const
const cut = { part: "cutOut", apply: withCut } as const
const turn = { part: "straighten", apply: withTurn(2) } as const

describe("a photo edit on the web", () => {
  it("sends the whole recipe each time and leaves one undo step for each edit", async () => {
    const { client, photos, calls, node, shown } = await desk()
    const first = photos.change({ node, ...light })
    await settle()
    expect(calls[0]).toMatchObject({ from: original, recipe: { light: "auto" } })
    await calls[0]!.answer()
    expect(await first).toBe("done")
    const lit = shown()!
    const second = photos.change({ node, ...turn })
    await settle()
    expect(calls[1]).toMatchObject({ from: lit, recipe: { light: "auto", straighten: 2 } })
    await calls[1]!.answer()
    expect(await second).toBe("done")
    const both = shown()!
    client.undo()
    expect(shown()).toBe(lit)
    client.undo()
    expect(shown()).toBe(original)
    client.redo()
    client.redo()
    expect(shown()).toBe(both)
  })

  it("goes back to the original in one step", async () => {
    const { photos, calls, node, shown, client } = await desk()
    const made = photos.change({ node, ...light })
    await settle()
    await calls[0]!.answer()
    await made
    const lit = shown()
    const back = photos.original(node)
    await settle()
    expect(calls[1]!.recipe).toEqual({})
    await calls[1]!.answer()
    expect(await back).toBe("done")
    expect(shown()).toBe(original)
    client.undo()
    expect(shown()).toBe(lit)
  })

  it("puts a slow cut-out on top of the edits made while it ran", async () => {
    const { client, photos, calls, node, shown } = await desk()
    const cutting = photos.change({ node, ...cut })
    await settle()
    const lighting = photos.change({ node, ...light })
    await settle()
    expect(calls[1]!.recipe).toEqual({ light: "auto" })
    await calls[1]!.answer()
    expect(await lighting).toBe("done")
    const lit = shown()!
    expect(calls[0]!.signal.aborted).toBe(true)
    await calls[0]!.answer()
    expect(shown()).toBe(lit)
    expect(calls[2]).toMatchObject({ from: lit, recipe: { cutOut: {}, light: "auto" } })
    await calls[2]!.answer()
    expect(await cutting).toBe("done")
    client.undo()
    expect(shown()).toBe(lit)
  })

  it("drops a result when the photo was replaced, deleted or changed by someone else", async () => {
    const { client, photos, calls, node, shown } = await desk()
    const replaced = photos.change({ node, ...cut })
    await settle()
    const fills = [{ kind: "image" as const, asset: other, fit: "fill" as const }]
    client.push([{ node, prop: "fills", value: fills }])
    await calls[0]!.answer()
    expect(await replaced).toBe("dropped")
    expect(shown()).toBe(other)
    const deleted = photos.change({ node, ...cut })
    await settle()
    client.push(intentWrites(client.view(), [{ op: "remove", targets: [node] }])!.writes)
    await calls[1]!.answer()
    expect(await deleted).toBe("dropped")
    expect(photos.jobs()).toEqual([])
  })

  it("drops a result when another tab changed the photo first, and keeps what that tab made", async () => {
    const { client, remote, photos, calls, node, shown } = await desk()
    const elsewhere = await openDoomDeck(remote, "deck", { storage: memoryStorage() })
    if (!elsewhere.ok) throw new Error("the other tab did not open")
    const cutting = photos.change({ node, ...cut })
    await settle()
    const [paint] = doom.propOf(elsewhere.deck.view().nodes.get(node), "fills")!
    elsewhere.deck.push([{ node, prop: "fills", value: [{ ...(paint as doom.ImagePaint), asset: other }] }])
    expect(await elsewhere.deck.sync()).toEqual({ ok: true })
    await client.catchUp()
    expect(shown()).toBe(other)
    await calls[0]!.answer()
    expect(await cutting).toBe("dropped")
    expect(shown()).toBe(other)
  })

  it("takes the ground shadow away with the cut-out, in the same step", async () => {
    const { client, photos, calls, node } = await desk()
    const shadows = () => {
      const view = client.view()
      return doom
        .childrenOf(view, doom.parentOf(view.nodes.get(node)!)!.id)
        .filter((layer) => doom.propOf(layer, "name") === "House shadow")
    }
    const cutting = photos.change({ node, ...cut })
    await settle()
    await calls[0]!.answer()
    await cutting
    expect(shadows()).toHaveLength(1)
    const back = photos.change({ node, part: "cutOut", apply: without("cutOut") })
    await settle()
    await calls[1]!.answer()
    await back
    expect(shadows()).toHaveLength(0)
    client.undo()
    expect(shadows()).toHaveLength(1)
  })

  it("stays dropped when an undone photo comes back with redo", async () => {
    const { client, photos, calls, node, shown } = await desk()
    const lighting = photos.change({ node, ...light })
    await settle()
    await calls[0]!.answer()
    await lighting
    const lit = shown()
    const cutting = photos.change({ node, ...cut })
    await settle()
    client.push([{ node, prop: "name", value: "Home" }])
    client.undo()
    client.undo()
    client.redo()
    expect(shown()).toBe(lit)
    await calls[1]!.answer()
    expect(await cutting).toBe("dropped")
    expect(shown()).toBe(lit)
  })

  it("takes the running edit back when undo comes before its result", async () => {
    const { client, photos, calls, node, tree, shown } = await desk()
    client.push([{ node: tree, prop: "name", value: "Oak" }])
    const cutting = photos.change({ node, ...cut })
    await settle()
    client.undo()
    expect(photos.jobs()).toEqual([])
    expect(doom.propOf(client.view().nodes.get(tree), "name")).toBe("Oak")
    await calls[0]!.answer()
    expect(await cutting).toBe("cancelled")
    expect(shown()).toBe(original)
    client.undo()
    expect(doom.propOf(client.view().nodes.get(tree), "name")).toBe("Tree")
  })

  it("keeps the running edit when undo takes back later work on another layer", async () => {
    const { client, photos, calls, node, tree, shown } = await desk()
    const cutting = photos.change({ node, ...cut })
    await settle()
    client.push([{ node: tree, prop: "name", value: "Oak" }])
    client.undo()
    expect(doom.propOf(client.view().nodes.get(tree), "name")).toBe("Tree")
    await calls[0]!.answer()
    expect(await cutting).toBe("done")
    expect(shown()).not.toBe(original)
  })

  it("cancels, and paints nothing when the answer comes anyway", async () => {
    const { photos, calls, node, shown } = await desk()
    const cutting = photos.change({ node, ...cut })
    await settle()
    photos.cancel(photos.jobs()[0]!.id)
    expect(calls[0]!.signal.aborted).toBe(true)
    await calls[0]!.answer()
    expect(await cutting).toBe("cancelled")
    expect(shown()).toBe(original)
  })

  it("lets the last of two changes of the same kind win", async () => {
    const { photos, calls, node, shown } = await desk()
    const first = photos.change({ node, ...light })
    await settle()
    const second = photos.change({ node, part: "light", apply: withLight(40) })
    await settle()
    await calls[1]!.answer()
    const kept = shown()
    await calls[0]!.answer()
    expect([await first, await second]).toEqual(["cancelled", "done"])
    expect(calls[1]!.recipe).toEqual({ light: { auto: 40 } })
    expect(shown()).toBe(kept)
  })

  it("asks again while the photo is still being made, and says so only after five minutes", async () => {
    const { photos, calls, node, refused, pauses } = await desk()
    const cutting = photos.change({ node, ...cut })
    const waiting = { ok: false, refusal: "waiting" } as const
    await settle()
    for (let at = 0; at < 3; at += 1) await calls[at]!.answer(waiting)
    expect(pauses).toHaveLength(3)
    expect(refused).not.toHaveBeenCalled()
    for (let at = 3; at < calls.length; at += 1) await calls[at]!.answer(waiting)
    expect(await cutting).toBe("refused")
    expect(refused).toHaveBeenCalledExactlyOnceWith("late", "cutOut")
  })

  it.each(["service", "subject", "offline", "busy"] as const)(
    "leaves the photo as it was when the server says %s",
    async (refusal) => {
      const { photos, calls, node, refused, shown } = await desk()
      const cutting = photos.change({ node, ...cut })
      await settle()
      await calls[0]!.answer({ ok: false, refusal })
      expect(await cutting).toBe("refused")
      expect(refused).toHaveBeenCalledExactlyOnceWith(refusal, "cutOut")
      expect(shown()).toBe(original)
      expect(photos.jobs()).toEqual([])
    },
  )

  it("adds erased marks to the ones already there, and removes one part without the others", async () => {
    const { photos, calls, node } = await desk()
    const mark = { box: { x: 0, y: 0, w: 0.1, h: 0.1 } }
    const once = photos.change({ node, part: "erase", apply: withErased([mark]) })
    await settle()
    await calls[0]!.answer()
    await once
    const twice = photos.change({ node, part: "erase", apply: withErased([mark]) })
    await settle()
    expect(calls[1]!.recipe.erase).toHaveLength(2)
    await calls[1]!.answer()
    await twice
    const lit = photos.change({ node, ...light })
    await settle()
    await calls[2]!.answer()
    await lit
    void photos.change({ node, part: "erase", apply: without("erase") })
    await settle()
    expect(calls[3]!.recipe).toEqual({ light: "auto" })
  })
})
