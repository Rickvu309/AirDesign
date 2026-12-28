import type { ScreenPart, ScreenParts, SwappedScreen } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { placementRules, startRules } from "@airdesign/taste"

import type { PhotoSplit } from "./deck-host.js"
import { onceIds } from "./once-ids.js"
import { screenSwap, type SwapAsk, type Swapped } from "./screen-swap.js"
import { outOf } from "./split-check.js"
import { type SplitLayer, withGroups } from "./split-groups.js"
import { hex } from "./split-layers.js"
import type { Swap } from "./split-swap.js"
import { hasLetters } from "./split-units.js"

type Refused = Extract<Swapped, { readonly ok: false }>

export async function swapScreenshot(
  ask: Omit<SwapAsk, "words"> & { readonly once: string },
): Promise<({ readonly ok: true } & SwappedScreen) | Refused | { readonly ok: false; readonly refusal: "limit" }> {
  const swap = await screenSwap({ ...ask, words: [] })
  if (!swap.ok) return swap
  const { mint } = onceIds(ask.once)
  const made = doom.intentWrites(ask.view, [swap.intent], { mint, placement: placementRules, starts: startRules })
  if ("refused" in made) return { ok: false, refusal: "limit" }
  const { changed, moved, unsure, doubted, gone, kept, lost, names, left, stale, message, maybe } = swap
  const told = message !== undefined ? "out" : maybe === undefined ? undefined : "maybe"
  return {
    ok: true,
    ...(told === undefined ? {} : { message: told }),
    writes: made.writes,
    whole: swap.whole === true,
    changed: changed.size + moved.length,
    unsure: unsure.length + doubted.size,
    added: newOf(ask.view, made.after, swap),
    gone,
    kept: kept.map((id) => names.get(id) ?? ""),
    lost,
    out: outOf(ask.view, made.after, swap).map(({ id, reads }) => ({ node: id, name: reads })),
    check: [...left, ...stale].map(({ id }) => ({
      node: id,
      name: names.get(id) ?? doom.propOf(ask.view.nodes.get(id), "name") ?? "",
    })),
  }
}

function shortly([first, ...rest]: readonly string[]): string {
  const amount = rest.find((text) => !hasLetters({ text }) && /\d/u.test(text))
  return [first, amount].filter((text) => text !== undefined).join(", ")
}

function newOf(before: doom.Doom, after: doom.Doom, { intent, added, doubted }: Swap): SwappedScreen["added"] {
  const names = new Set(added)
  const says = (node: doom.Node): string[] => {
    if (doom.propOf(node, "hidden") === true) return []
    const text = doom.propOf(node, "text")?.chars ?? doubted.get(doom.propOf(node, "name") ?? "") ?? ""
    return [...(text === "" ? [] : [text]), ...doom.childrenOf(after, node.id).flatMap(says)]
  }
  return doom
    .descendantsOf(after, intent.target)
    .filter((node) => !before.nodes.has(node.id) && names.has(doom.propOf(node, "name") ?? ""))
    .map((node) => ({ node: node.id, name: shortly(says(node)) }))
}

const mostParts = 400
const mostColors = 6
const kinds = { words: "words", shape: "box", picture: "picture", group: "group" } as const

const colourOf = (layer: SplitLayer) =>
  layer.kind === "words"
    ? layer.color
    : layer.kind === "shape"
      ? layer.fill.kind === "flat"
        ? layer.fill.rgb
        : layer.fill.at
      : layer.kind === "picture"
        ? layer.colour
        : null

const textOf = (layer: SplitLayer) => (layer.kind === "words" || layer.kind === "picture" ? layer.text : undefined)

export function screenParts(split: Extract<PhotoSplit, { readonly ok: true }>): ScreenParts {
  const layers = withGroups(split.layers)
  const page = layers.find(({ parent }) => parent < 0)!
  const areas = new Map<string, number>()
  const letters = new Map<string, number>()
  for (const layer of layers) {
    const [colour, { w, h }] = [colourOf(layer), layer.box]
    if (colour !== null && layer.kind === "shape") areas.set(hex(colour), (areas.get(hex(colour)) ?? 0) + w * h)
    if (layer.kind === "words") letters.set(layer.family, (letters.get(layer.family) ?? 0) + layer.text.length)
  }
  let left = mostParts
  const inside = (parent: number): ScreenPart[] => {
    const own = layers.filter((layer) => layer.parent === parent).slice(0, left)
    left -= own.length
    return own.map((layer) => {
      const [text, colour, parts] = [textOf(layer), colourOf(layer), inside(layer.id)]
      const { x, y, w, h } = layer.box
      return {
        kind: kinds[layer.kind],
        box: [Math.round(x), Math.round(y), Math.round(w), Math.round(h)],
        ...(text === undefined ? {} : { text }),
        ...(colour === null ? {} : { color: hex(colour) }),
        ...(parts.length === 0 ? {} : { parts }),
      }
    })
  }
  const most = (counts: ReadonlyMap<string, number>) =>
    [...counts].toSorted(([, a], [, b]) => b - a).map(([name]) => name)
  return {
    size: [split.width, split.height],
    parts: inside(page.id),
    colors: most(areas).slice(0, mostColors),
    fonts: most(letters),
  }
}
