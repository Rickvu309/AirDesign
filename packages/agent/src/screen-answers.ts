import type { ScreenPart, ScreenParts, SwappedScreen } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { placementRules, startRules } from "@airdesign/taste"

import type { PhotoSplit } from "./deck-host.js"
import { onceIds } from "./once-ids.js"
import { screenSwap, type SwapAsk, type Swapped } from "./screen-swap.js"
import { type SplitLayer, withGroups } from "./split-groups.js"
import { hex } from "./split-layers.js"

type Refused = Extract<Swapped, { readonly ok: false }>

export async function swapScreenshot(
  ask: Omit<SwapAsk, "words"> & { readonly once: string },
): Promise<({ readonly ok: true } & SwappedScreen) | Refused | { readonly ok: false; readonly refusal: "limit" }> {
  const swap = await screenSwap({ ...ask, words: [] })
  if (!swap.ok) return swap
  const { mint } = onceIds(ask.once)
  const made = doom.intentWrites(ask.view, [swap.intent], { mint, placement: placementRules, starts: startRules })
  if ("refused" in made) return { ok: false, refusal: "limit" }
  const { changed, moved, unsure, doubted, added, gone, kept, lost, names, left, stale, out } = swap
  return {
    ok: true,
    writes: made.writes,
    whole: swap.whole === true,
    changed: changed.size + moved.length,
    unsure: unsure.length + doubted.size,
    added,
    gone,
    kept: kept.map((id) => names.get(id) ?? ""),
    lost,
    out,
    check: [...left, ...stale].map(({ id }) => ({
      node: id,
      name: names.get(id) ?? doom.propOf(ask.view.nodes.get(id), "name") ?? "",
    })),
  }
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
