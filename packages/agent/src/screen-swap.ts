import { readStoredPicture, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { PhotoSplit, SplitAsk, TraceCrop } from "./deck-host.js"
import { shownImage } from "./photo-layer.js"
import { withGroups } from "./split-groups.js"
import { checkedSwap } from "./split-check.js"
import { layersIn, shapeLook, type Split } from "./split-layers.js"
import { isSamePage, scaleFor, snap } from "./split-page.js"
import { blurryFor } from "./split-needs.js"
import { screenshotFills, shownOf, shownParts } from "./split-piece.js"
import { type Swap, swapOf } from "./split-swap.js"

type Refused = Extract<PhotoSplit, { readonly ok: false }>
type Spot = { readonly x: number; readonly y: number; readonly scale: number }
export type Swapped =
  | ({ readonly ok: true; readonly whole?: true } & Swap)
  | { readonly ok: false; readonly refusal: "unsplit" | "other" | "blurry"; readonly note: string }
  | Refused
export type SwapAsk = {
  readonly view: doom.Doom
  readonly target: doom.NodeId
  readonly asset: StoredPicture
  readonly words: readonly string[]
  readonly split: (asset: StoredPicture, ask: SplitAsk) => Promise<PhotoSplit>
  readonly size: (asset: StoredPicture, layer?: doom.Node) => Promise<doom.Natural | undefined>
}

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
  left: [],
  out: [],
  away: new Map(),
  stale: [],
} as const

function turnedWith(box: doom.Props["box"], { x, y, w, h }: TraceCrop): doom.Props["box"] {
  const across = (x + w / 2 - box.w / 2) * (box.flipH ? -1 : 1)
  const down = (y + h / 2 - box.h / 2) * (box.flipV ? -1 : 1)
  const turn = (box.rotation * Math.PI) / 180
  const middleX = box.x + box.w / 2 + across * Math.cos(turn) - down * Math.sin(turn)
  const middleY = box.y + box.h / 2 + across * Math.sin(turn) + down * Math.cos(turn)
  return { ...box, x: middleX - w / 2, y: middleY - h / 2, w, h }
}

function wholeSwap(layer: doom.Node, asset: StoredPicture, [was, now]: readonly [doom.Natural, doom.Natural]): Swapped {
  const [box, image] = [doom.propOf(layer, "box")!, shownImage(layer)!]
  const { at, crop: seen } = shownOf(layer, box, was)
  const taller = now.height / now.width / (was.height / was.width)
  const { crop: _crop, ...paint } = image
  const { x, y, w, h } = seen ?? { x: 0, y: 0, w: 1, h: 1 }
  const high = Math.min(1, h / taller)
  const fills = (given: Partial<typeof image>) =>
    doom.propOf(layer, "fills")!.map((each) => (each === image ? { ...paint, ...given, asset } : each))
  const same = Math.abs(taller - 1) < snap || image.fit === "tile"
  const shown = high === 1 && seen === undefined ? undefined : { x, y: Math.min(y / taller, 1 - high), w, h: high }
  const tall = h > taller ? (at.h * taller) / h : at.h
  const props = same
    ? { fills: fills(image) }
    : {
        fills: fills(shown === undefined ? { fit: "fill" } : { fit: "crop", crop: shown }),
        box: turnedWith(box, { ...at, h: tall }),
      }
  const names = new Map([[layer.id, doom.propOf(layer, "name") ?? ""]])
  const intent = { op: "redraw", target: layer.id, props: new Map([[layer.id, props]]), added: [], gone: [] } as const
  return { ok: true, whole: true, ...noChange, intent, names }
}

const refuse = (refusal: "unsplit" | "other" | "blurry", note: string) => ({ ok: false, refusal, note }) as const

const grouped = (split: Extract<PhotoSplit, { readonly ok: true }>): Split => {
  const layers = withGroups(split.layers)
  return { ...split, layers: layers.length > mostLayers ? split.layers : layers }
}

function withoutMessage(split: Split) {
  const message = split.layers.find((layer) => layer.kind === "group" && layer.role === "message")
  if (message === undefined) return { split }
  const away = new Set([message.id])
  for (const { id, parent } of split.layers) if (away.has(parent)) away.add(id)
  return { split: { ...split, layers: split.layers.filter(({ id }) => !away.has(id)) }, message }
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

function originalAfter(asset: StoredPicture, box: doom.Props["box"], spot: Spot, split: Split, window?: TraceCrop) {
  const all = { x: spot.x, y: spot.y, w: split.width * spot.scale, h: split.height * spot.scale }
  if (window === undefined) return { fills: screenshotFills(asset), box: { ...box, ...all } }
  const [x, y] = [Math.max(all.x, window.x), Math.max(all.y, window.y)]
  const w = Math.min(all.x + all.w, window.x + window.w) - x
  const h = Math.min(all.y + all.h, window.y + window.h) - y
  const crop = { x: (x - all.x) / all.w, y: (y - all.y) / all.h, w: w / all.w, h: h / all.h }
  return { fills: [{ kind: "image", asset, fit: "crop", crop } as const], box: { ...box, x, y, w, h } }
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
  const blurry = blurryFor(fresh, words)
  if (blurry !== undefined) return refuse("blurry", blurry)
  const [{ split: before, message: lying }, { split: after, message }] = [
    withoutMessage(grouped(old)),
    withoutMessage(grouped(fresh)),
  ]
  const at = { x: box.x + shown.at.x, y: box.y + shown.at.y, scale: shown.at.w / before.width }
  if (!isSamePage(before, after))
    return refuse("other", "This looks like another page of the app: almost none of its words are on the old one.")
  const scale = scaleFor(before, after, at.scale, shown.all.w)
  const spot = { x: box.x + shown.all.x, y: box.y + shown.all.y, scale }
  const window = { ...shown.at, x: at.x, y: at.y }
  const seen = shown.crop === undefined ? after : within(after, spot, window)
  const { swap, check } = swapOf(view, frame, [screenOf(before, at), screenOf(seen, spot)], {
    wide: shown.at.w,
    scale: Math.max(at.scale, scale),
    sharp: Math.abs(at.scale / scale - 1) < snap,
    messages: {
      old: lying?.name,
      over: message && {
        x: spot.x + message.box.x * scale,
        y: spot.y + message.box.y * scale,
        w: message.box.w * scale,
        h: message.box.h * scale,
      },
    },
    original: originalAfter(asset, box, spot, after, shown.crop === undefined ? undefined : window),
  })
  const checked = checkedSwap(view, frame, swap, check)
  return { ok: true, ...checked, ...(message === undefined ? {} : { message: message.name }) }
}
