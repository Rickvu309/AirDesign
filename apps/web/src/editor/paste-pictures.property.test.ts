import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { type Clip, keepMedia, readMedia } from "@airdesign/live"
import { afterEach, expect, it, vi } from "vitest"
import { geometryOf } from "@/editing/slide-geometry"
import { grow, landed, spot } from "./testing/doom-fixtures"
import { arranged, markCopy, pastedLayers } from "./canvas-gestures/index"
import { noSelection, pictureRefusals } from "./deck-session/index"

const held = new Map<string, Set<string>>()
const parts = new Map<string, Uint8Array>()
const videos = new Set<string>()
const full = new Set<string>()
const shelf = new Map<string, Clip>()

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
  shelveClip: async (mark: string, clip: Clip) => void shelf.set(mark, clip),
  shelvedClip: async (mark: string) => shelf.get(mark),
  bringFilmFiles: async (deck: string, from: string, sha256s: readonly string[]) => {
    const files = new Set(sha256s.filter((sha256) => videos.has(sha256) && held.get(from)?.has(sha256)))
    if (files.size > 0 && full.has(deck)) return { files: new Set<string>(), refused: true }
    held.set(deck, new Set([...(held.get(deck) ?? []), ...files]))
    return { files, refused: false }
  },
}))

afterEach(() => {
  held.clear()
  parts.clear()
  videos.clear()
  full.clear()
  shelf.clear()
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

const camera = { az: 0, el: 10, far: 4, mm: 50, x: 0, y: 0, roll: 0 }
const actor = (cast: string) => ({
  cast,
  form: "solid",
  clone: { n: 1, how: "one", gap: 1, word: "", dress: 0 },
  move: { how: "spin", amount: 1, every: 4 },
  ...{ size: 1, turn: 0, tilt: 0, x: 0, y: 0, at: 0 },
})
const colors = doom.deckOf(grow([]).view).theme.colors
const shot = {
  beats: 4,
  actors: [actor("photo"), actor("clip")],
  camera: { from: camera, to: camera, ease: "push" },
  ground: colors.text,
  floor: true,
  word: { text: "KITE", place: "behind", size: 0.9, ink: colors.text },
  light: { az: -38, el: 48, hard: 0.7 },
  sound: "hit",
}

function film(layers: Parameters<typeof grow>[0], media: Readonly<Record<string, string>>) {
  const grown = grow(layers)
  const deck = doom.deckNode(grown.view)!
  const nodes = new Map(grown.view.nodes).set(deck.id, { ...deck, product: "motion" })
  const materials = Object.entries(media).map(([id, sha256]) => ({
    node: deck.id,
    prop: `film.material.${id}` as never,
    value: { name: id, from: { media: sha256 }, thick: 0, colors: [colors.text] },
  }))
  return { ...grown, view: landed({ ...grown.view, nodes }, materials) }
}

it.each([false, true])(
  "brings a pasted shot's photo and video, and says so when there is no room: %s",
  async (none) => {
    const [photo, clip] = [
      await keepMedia("deck-one", new Uint8Array([1])),
      await keepMedia("deck-one", new Uint8Array([2])),
    ]
    videos.add(clip)
    if (none) full.add("deck-two")
    const block = {
      type: "frame" as const,
      name: "Shot",
      props: { box: spot(0, 0, 100, 100), origin: { block: "film/shot", props: shot } },
    }
    const source = film([block], { photo, clip })
    const target = film([], {})
    const copying = opened("deck-one", source.view, source.slides[0]!, "c")
    const pasting = opened("deck-two", target.view, target.slides[0]!, "p")
    const refusals = pictureRefusals("deck-two")
    const roots = source.view.children.get(source.slides[0]!) ?? []
    arranged("copy", { ...copying.context(), selection: { ids: roots, inside: null } } as never)
    const before = pasting.client.view()
    arranged("paste", pasting.context() as never)
    await vi.waitFor(() => expect(pasting.client.view()).not.toBe(before))
    expect([...doom.filmMedia(pasting.client.view())].sort()).toEqual([photo, clip].sort())
    expect([...(await readMedia("deck-two", [photo, clip])).keys()].sort()).toEqual(none ? [] : [photo, clip].sort())
    expect(pictureRefusals("deck-two") - refusals).toBe(none ? 1 : 0)
  },
)

it("pastes layers copied on a page that has since closed, and leaves any other clipboard alone", async () => {
  const sha256 = await keepMedia("deck-one", new Uint8Array([5]))
  const fills = [{ kind: "image", asset: sha256, fit: "fill" }] as const
  const source = grow([{ type: "shape", name: "Picture", props: { box: spot(0, 0, 100, 100), fills } }])
  const target = grow([])
  const copying = opened("deck-one", source.view, source.slides[0]!, "c")
  const pasting = opened("deck-two", target.view, target.slides[0]!, "p")
  const copied = () => {
    const kept = new Map<string, string>()
    const roots = source.view.children.get(source.slides[0]!) ?? []
    arranged("copy", { ...copying.context(), selection: { ids: roots, inside: null } } as never)
    markCopy({ setData: (kind: string, text: string) => kept.set(kind, text) } as never)
    return { getData: (kind: string) => kept.get(kind) ?? "" } as never
  }
  const closed = copied()
  copied()
  await vi.waitFor(() => expect(shelf.size).toBe(2))
  const before = pasting.client.view()
  expect(pastedLayers(pasting.context() as never, { getData: () => "<p>Words</p>" } as never)).toBe(false)
  expect(pastedLayers(pasting.context() as never, closed)).toBe(true)
  await vi.waitFor(() => expect(pasting.client.view()).not.toBe(before))
  expect([...doom.imageAssets(pasting.client.view())]).toEqual([sha256])
  expect([...(await readMedia("deck-two", [sha256])).keys()]).toEqual([sha256])
})
