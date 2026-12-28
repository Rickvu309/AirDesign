import { readStoredPicture, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { PhotoSplit, SplitAsk, TraceCrop } from "./deck-host.js"
import { shownImage } from "./photo-layer.js"
import { withGroups } from "./split-groups.js"
import { layersIn, shapeLook, type Split } from "./split-layers.js"
import { screenshotFills, shownOf, shownParts } from "./split-piece.js"
import { type Swap, swapOf } from "./split-swap.js"

type Refused = Extract<PhotoSplit, { readonly ok: false }>
type Spot = { readonly x: number; readonly y: number; readonly scale: number }
export type Swapped =
  | ({ readonly ok: true; readonly whole?: true } & Swap)
  | { readonly ok: false; readonly refusal: "unsplit" | "other"; readonly note: string }
  | Refused
export type SwapAsk = {
  readonly view: doom.Doom
  readonly target: doom.NodeId
  readonly asset: StoredPicture
  readonly words: readonly string[]
  readonly split: (asset: StoredPicture, ask: SplitAsk) => Promise<PhotoSplit>
  readonly size: (asset: StoredPicture, layer?: doom.Node) => Promise<doom.Natural | undefined>
}

const snap = 0.03
const leastShared = 0.2
const leastRead = 5
const mostLayers = 2_000

const noChange = {
  changed: new Map(),
  moved: [],
  added: [],
  gone: [],
  kept: [],
  unsure: [],
  doubted: new Map(),
  lost: [],
} as const

function wholeSwap(layer: doom.Node, asset: StoredPicture, [was, now]: readonly [doom.Natural, doom.Natural]): Swapped {
  const [box, image] = [doom.propOf(layer, "box")!, shownImage(layer)!]
  const { at, crop } = shownOf(layer, box, was)
  const taller = now.height / now.width / (was.height / was.width)
  const same = Math.abs(taller - 1) < snap
  const { crop: _crop, ...paint } = image
  const cropped = { x: crop?.x ?? 0, y: (crop?.y ?? 0) / taller, w: crop?.w ?? 1, h: (crop?.h ?? 1) / taller }
  const fits = cropped.y + cropped.h <= 1
  const shows = fits ? ({ fit: "crop", crop: cropped } as const) : ({ fit: "fill" } as const)
  const next = { ...(same ? image : { ...paint, ...shows }), asset }
  const fills = doom.propOf(layer, "fills")!.map((each) => (each === image ? next : each))
  const props = {
    fills,
    ...(same || fits || crop !== undefined ? {} : { box: { ...box, h: (at.w * now.height) / now.width } }),
  }
  const names = new Map([[layer.id, doom.propOf(layer, "name") ?? ""]])
  const intent = { op: "redraw", target: layer.id, props: new Map([[layer.id, props]]), added: [], gone: [] } as const
  return { ok: true, whole: true, ...noChange, intent, names }
}

const refuse = (refusal: "unsplit" | "other", note: string) => ({ ok: false, refusal, note }) as const

const middleOf = (values: readonly number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!

function sizesOf({ layers }: Split): ReadonlyMap<string, number> {
  const found = new Map<string, number | null>()
  for (const layer of layers)
    if (layer.kind === "words" && /\p{L}{2}/u.test(layer.text))
      found.set(layer.text, found.has(layer.text) ? null : layer.size)
  return new Map([...found].flatMap(([text, size]) => (size === null ? [] : [[text, size] as const])))
}

function scaleFor(before: Split, after: Split, scale: number, wide: number): number | undefined {
  const [old, fresh] = [sizesOf(before), sizesOf(after)]
  const ratios = [...fresh].flatMap(([text, size]) => (old.has(text) ? [old.get(text)! / size] : []))
  const least = Math.min(old.size, fresh.size)
  if (least >= leastRead && ratios.length < least * leastShared) return undefined
  const byWidth = wide / after.width
  if (ratios.length === 0) return byWidth
  const own = scale * middleOf(ratios)
  return [byWidth, scale].find((each) => Math.abs(own / each - 1) < snap) ?? own
}

const grouped = (split: Extract<PhotoSplit, { readonly ok: true }>): Split => {
  const layers = withGroups(split.layers)
  return { ...split, layers: layers.length > mostLayers ? split.layers : layers }
}

const pageOf = ({ layers }: Split) => layers.find(({ parent }) => parent < 0)!

function screenOf(split: Split, { x, y, scale }: Spot) {
  const page = pageOf(split)
  return {
    split,
    at: { x, y, scale },
    tree: layersIn(split, { x: -x / scale, y: -y / scale, scale }, page.id),
    fills: split.clear || page.kind !== "shape" ? undefined : shapeLook(page, scale).fills,
  }
}

function within(split: Split, { x, y, scale }: Spot, window: TraceCrop): Split {
  const page = pageOf(split)
  const shows = ({ box }: Split["layers"][number]) =>
    x + (box.x + box.w) * scale > window.x &&
    y + (box.y + box.h) * scale > window.y &&
    x + box.x * scale < window.x + window.w &&
    y + box.y * scale < window.y + window.h
  return { ...split, layers: split.layers.filter((layer) => layer === page || shows(layer)) }
}

function screenHolding(view: doom.Doom, id: doom.NodeId) {
  for (let at = view.nodes.get(id); at !== undefined; at = view.nodes.get(doom.parentOf(at)?.id as doom.NodeId)) {
    if (at.type === "slide") return undefined
    const { original } = shownParts(view, at.id)
    if (original !== undefined) return { frame: at, original }
  }
  return undefined
}

export async function screenSwap({ view, target, asset, words, split, size }: SwapAsk): Promise<Swapped> {
  const held = screenHolding(view, target)
  const layer = held === undefined ? view.nodes.get(target)! : held.original
  const was = readStoredPicture(shownImage(layer)?.asset)
  if (held === undefined && was !== undefined && doom.propOf(layer, "box") !== undefined) {
    const sizes = [await size(was, layer), await size(asset)] as const
    if (sizes[0] !== undefined && sizes[1] !== undefined) return wholeSwap(layer, asset, [sizes[0], sizes[1]])
  }
  if (held === undefined || was === undefined)
    return refuse("unsplit", "This frame doesn't hold a screenshot that split took apart, so nothing can be compared.")
  const { frame, original } = held
  const box = doom.propOf(original, "box")!
  const shown = shownOf(original, box, (await size(was, original)) ?? { width: box.w, height: box.h })
  const [old, fresh] = await Promise.all([
    split(was, { words: [], ...(shown.crop === undefined ? {} : { crop: shown.crop }) }),
    split(asset, { words }),
  ])
  if (!old.ok) return old
  if (!fresh.ok) return fresh
  const [before, after] = [grouped(old), grouped(fresh)]
  const at = { x: box.x + shown.at.x, y: box.y + shown.at.y, scale: shown.at.w / before.width }
  const scale = scaleFor(before, after, at.scale, shown.all.w)
  if (scale === undefined)
    return refuse("other", "This looks like another page of the app: almost none of its words are on the old one.")
  const spot = { x: box.x + shown.all.x, y: box.y + shown.all.y, scale }
  const seen = shown.crop === undefined ? after : within(after, spot, { ...shown.at, x: at.x, y: at.y })
  return {
    ok: true,
    ...swapOf(view, frame, [screenOf(before, at), screenOf(seen, spot)], {
      wide: shown.at.w,
      scale: Math.max(at.scale, scale),
      sharp: Math.abs(at.scale / scale - 1) < snap,
      original: {
        fills: screenshotFills(asset),
        box: { ...box, x: spot.x, y: spot.y, w: after.width * spot.scale, h: after.height * spot.scale },
      },
    }),
  }
}
