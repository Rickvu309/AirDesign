import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { keepMedia, readMedia } from "@airdesign/live"
import { afterEach, expect, it, vi } from "vitest"
import { geometryOf } from "@/editing/slide-geometry"
import { grow, landed, spot } from "./testing/doom-fixtures"
import { arranged } from "./canvas-gestures/index"
import { noSelection } from "./deck-session/index"

const held = new Map<string, Set<string>>()
const parts = new Map<string, Uint8Array>()

async function hashOf(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes)))
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

vi.mock(import("@airdesign/live"), async (importOriginal) => ({
  ...(await importOriginal()),
  keepMedia: async (deck: string, bytes: Uint8Array) => {
    const sha256 = await hashOf(bytes)
    parts.set(sha256, bytes)
    held.set(deck, new Set([...(held.get(deck) ?? []), sha256]))
    return sha256
  },
  readMedia: async (deck: string, hashes: readonly string[]) =>
    new Map(hashes.flatMap((sha256) => (held.get(deck)?.has(sha256) ? [[sha256, parts.get(sha256)!] as const] : []))),
  flushMedia: async () => ({ ok: true, refused: 0 }),
}))

afterEach(() => {
  held.clear()
  parts.clear()
})

function minter(prefix: string) {
  let next = 0
  return () => doom.nodeId(`${prefix}:${String((next += 1))}`)
}

function opened(deck: string, view: doom.Doom, slide: doom.NodeId, prefix: string) {
  let now = view
  const client = {
    deck,
    view: () => now,
    mint: minter(prefix),
    push: (writes: readonly doom.Write[]) => {
      now = landed(now, writes)
      return { ok: true }
    },
  }
  const geometry = geometryOf(doom.resolveSlide(view, slide, doom.measureWith({})))
  return {
    client,
    context: () => ({
      client: client as never,
      view: now,
      geometry,
      measure: null,
      selection: noSelection,
      slide,
      onSelection: () => undefined,
    }),
  }
}

const decks = ["deck-one", "deck-two", "deck-three"] as const

it("keeps every pasted picture readable in the deck it lands in, whichever deck it was copied from", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.uniqueArray(fc.uint8Array({ minLength: 1, maxLength: 8 }), {
        minLength: 1,
        maxLength: 4,
        selector: (bytes) => bytes.join(","),
      }),
      fc.constantFrom(...decks),
      fc.constantFrom(...decks),
      async (pictures, from, into) => {
        held.clear()
        parts.clear()
        const assets = await Promise.all(pictures.map((bytes) => keepMedia(from, bytes)))
        const source = grow(
          assets.map((asset, index) => ({
            type: "shape",
            name: `p${String(index)}`,
            props: { box: spot(index * 120, 0, 100, 100), fills: [{ kind: "image", asset, fit: "fill" }] },
          })),
        )
        const target = from === into ? source : grow([])
        const copying = opened(from, source.view, source.slides[0]!, "c")
        const pasting = from === into ? copying : opened(into, target.view, target.slides[0]!, "p")
        const all = source.slides[0]!
        const roots = source.view.children.get(all) ?? []
        arranged("copy", { ...copying.context(), selection: { ids: roots, inside: null } } as never)
        const before = pasting.client.view()
        arranged("paste", pasting.context() as never)
        await vi.waitFor(() => expect(pasting.client.view()).not.toBe(before))
        const pasted = [...doom.imageAssets(pasting.client.view())]
        expect(pasted.sort()).toEqual([...new Set(assets)].sort())
        expect([...(await readMedia(into, pasted)).keys()].sort()).toEqual(pasted.sort())
      },
    ),
    { numRuns: 20 },
  )
})

it("carries a pasted figure's stored model into the deck it lands in", async () => {
  const sha256 = await keepMedia("deck-one", new Uint8Array([7, 7, 7]))
  const parts = [{ name: "Sofa", material: "Fabric", shape: { kind: "mesh", stored: sha256 } }]
  const source = grow([
    {
      type: "frame",
      name: "Sofa",
      props: { box: spot(0, 0, 100, 100), origin: { block: "figure", props: { parts } } },
    },
  ])
  const target = grow([])
  const copying = opened("deck-one", source.view, source.slides[0]!, "c")
  const pasting = opened("deck-two", target.view, target.slides[0]!, "p")
  const roots = source.view.children.get(source.slides[0]!) ?? []
  arranged("copy", { ...copying.context(), selection: { ids: roots, inside: null } } as never)
  const before = pasting.client.view()
  arranged("paste", pasting.context() as never)
  await vi.waitFor(() => expect(pasting.client.view()).not.toBe(before))
  expect([...(await readMedia("deck-two", [sha256])).keys()]).toEqual([sha256])
})
