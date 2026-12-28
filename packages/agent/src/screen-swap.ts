import { readStoredPicture, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { PhotoSplit, SplitAsk, SplitPart, TraceCrop } from "./deck-host.js"
import { shownImage } from "./photo-layer.js"
import { type SplitLayer, withGroups } from "./split-groups.js"
import { checkedSwap } from "./split-check.js"
import { layersIn, shapeLook, type Split } from "./split-layers.js"
import { isSamePage, scaleFor, snap } from "./split-page.js"
import { blurryFor, coveredNote } from "./split-needs.js"
import { screenshotFills, shownOf, shownParts } from "./split-piece.js"
import { insideOf, messageOver } from "./split-phone.js"
import { type Swap, swapOf } from "./split-swap.js"

type Refused = Extract<PhotoSplit, { readonly ok: false }>
type Spot = { readonly x: number; readonly y: number; readonly scale: number }
export type Swapped =
  | ({ readonly ok: true; readonly whole?: true } & Swap)
  | { readonly ok: false; readonly refusal: "unsplit" | "other" | "blurry" | "covered"; readonly note: string }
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
const nearly = 0.02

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

const refuse = (refusal: "unsplit" | "other" | "blurry" | "covered", note: string) =>
  ({ ok: false, refusal, note }) as const

const grouped = (split: Extract<PhotoSplit, { readonly ok: true }>): Split => {
  const layers = withGroups(split.layers)
  return { ...split, layers: layers.length > mostLayers ? split.layers : layers }
}

type Screenshot = Extract<PhotoSplit, { readonly ok: true }>
type Message = { readonly name: string; readonly box: TraceCrop }

function withoutMessage(shot: Screenshot): { readonly shot: Screenshot; readonly message?: Message } {
  const { layers } = grouped(shot)
  const groups = layers.filter((layer) => layer.kind === "group" && layer.role === "message")
  const over = messageOver(shot.layers, shot)
  if (groups.length === 0 || over === undefined) return { shot }
  const away = new Set(groups.map(({ id }) => id))
  for (const { id, parent } of layers) if (away.has(parent)) away.add(id)
  const rest = shot.layers.filter(({ id }) => !away.has(id))
  return { shot: { ...shot, layers: rest }, message: { name: groups[0]!.name, box: over.box } }
}

const linesIn = ({ layers }: Screenshot, over: Pick<Message, "box">) =>
  insideOf(layers, over)
    .flatMap((part) => (part.kind === "shape" || part.text === undefined ? [] : [part.text]))
    .join("\n")

const laidIn = (box: TraceCrop, from: Spot, to: Spot): TraceCrop => ({
  x: (from.x + box.x * from.scale - to.x) / to.scale,
  y: (from.y + box.y * from.scale - to.y) / to.scale,
  w: (box.w * from.scale) / to.scale,
  h: (box.h * from.scale) / to.scale,
})

const isLaid = (layers: readonly SplitPart[], over: TraceCrop) =>
  layers.some(({ kind, parent, box }) => {
    const off = [box.x - over.x, box.y - over.y, box.x + box.w - over.x - over.w]
    return kind !== "words" && parent >= 0 && off.every((each) => Math.abs(each) < nearly * over.w)
  })

const pageOf = ({ layers }: { readonly layers: readonly SplitLayer[] }) => layers.find(({ parent }) => parent < 0)!

function screenOf(split: Split, { x, y, scale }: Spot) {
  const page = pageOf(split)
  return {
    split,
    at: { x, y, scale },
    tree: layersIn(split, { x: -x / scale, y: -y / scale, scale }, page.id),
    fills: split.clear || page.kind !== "shape" ? undefined : shapeLook(page, scale).fills,
  }
}

function within(split: Screenshot, { x, y, scale }: Spot, window: TraceCrop): Screenshot {
  const page = pageOf(split)
  const shows = ({ box }: SplitPart) =>
    x + (box.x + box.w) * scale > window.x &&
    y + (box.y + box.h) * scale > window.y &&
    x + box.x * scale < window.x + window.w &&
    y + box.y * scale < window.y + window.h
  return { ...split, layers: split.layers.filter((layer) => layer.id === page.id || shows(layer)) }
}

function originalAfter(
  asset: StoredPicture,
  box: doom.Props["box"],
  spot: Spot,
  split: Screenshot,
  window?: TraceCrop,
) {
  const all = { x: spot.x, y: spot.y, w: split.width * spot.scale, h: split.height * spot.scale }
  if (window === undefined) return { fills: screenshotFills(asset), box: { ...box, ...all } }
  const [x, y] = [Math.max(all.x, window.x), Math.max(all.y, window.y)]
  const w = Math.min(all.x + all.w, window.x + window.w) - x
  const h = Math.min(all.y + all.h, window.y + window.h) - y
  const crop = { x: (x - all.x) / all.w, y: (y - all.y) / all.h, w: Math.min(1, w / all.w), h: Math.min(1, h / all.h) }
  return { fills: [{ kind: "image", asset, fit: "crop", crop } as const], box: { ...box, x, y, w, h } }
}

const isSeen = (box: TraceCrop, { x, y, scale }: Spot, window: TraceCrop) =>
  x + box.x * scale < window.x + window.w &&
  x + (box.x + box.w) * scale > window.x &&
  y + box.y * scale < window.y + window.h &&
  y + (box.y + box.h) * scale > window.y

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
  const blurry = blurryFor(fresh, words, old)
  if (blurry !== undefined) return refuse("blurry", blurry)
  const isHeld = (name: string) => doom.descendantsOf(view, frame.id).some((node) => doom.propOf(node, "name") === name)
  const [seen, now] = [withoutMessage(old), withoutMessage(fresh)]
  const lying = seen.message !== undefined && isHeld(seen.message.name) ? seen.message : undefined
  const [before, after] = [lying === undefined ? old : seen.shot, now.shot]
  const at = { x: box.x + shown.at.x, y: box.y + shown.at.y, scale: shown.at.w / before.width }
  if (!isSamePage(before, after))
    return refuse("other", "This looks like another page of the app: almost none of its words are on the old one.")
  const scale = scaleFor(before, after, at.scale, shown.all.w)
  const spot = { x: box.x + shown.all.x, y: box.y + shown.all.y, scale }
  const window = { ...shown.at, x: at.x, y: at.y }
  if (now.message !== undefined && isSeen(now.message.box, spot, window))
    return refuse("covered", coveredNote(now.message.name))
  const stood = seen.message === undefined ? messageOver(old.layers, old) : undefined
  const inWindow = grouped(shown.crop === undefined ? after : within(after, spot, window))
  const { swap, check } = swapOf(view, frame, [screenOf(grouped(before), at), screenOf(inWindow, spot)], {
    wide: shown.at.w,
    scale: Math.max(at.scale, scale),
    sharp: Math.abs(at.scale / scale - 1) < snap,
    message: lying?.name,
    card: stood && { box: stood.box, stays: isLaid(after.layers, laidIn(stood.box, at, spot)) },
    original: originalAfter(asset, box, spot, after, shown.crop === undefined ? undefined : window),
  })
  const checked = checkedSwap(view, frame, swap, check)
  const maybe = messageOver(fresh.layers, fresh)
  const isNews = maybe !== undefined && linesIn(fresh, maybe) !== (stood && linesIn(old, stood))
  return { ok: true, ...checked, ...(isNews ? { maybe: maybe.from } : {}) }
}
