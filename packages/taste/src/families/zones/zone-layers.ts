import { pastMost, advise, quote } from "../../tree/index.js"
import type { Refuse, ZonePart } from "./zone-layout.js"

function layerClash(clash: string, elements: readonly ZonePart[], taken: readonly string[]): string {
  const part = elements.find(({ name }) => name.trim() === clash)!
  const kind = part.type.trim()
  const renamed = [`${clash} ${kind}`, `${clash} part`].find(
    (each) => kind.toLowerCase() !== clash.toLowerCase() && !taken.includes(each),
  )
  return `${quote(clash)} names the part ${quote(clash)}, which sits in layer ${quote(part.layer.trim())}, and the layer ${quote(clash)}. Rename the part in elements and in every link, hop and path that names it, for example to "${renamed ?? `${clash} node`}", or rename the layer`
}

export type LayerLimits = { readonly most: number; readonly across: number; readonly advised?: true }

const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

export function layersOf(
  elements: readonly ZonePart[],
  { most, across, advised }: LayerLimits,
  refuse: Refuse,
): readonly string[] {
  const named = elements.map(({ name }) => name.trim())
  if (named.includes("")) refuse("elements", "name every part")
  const repeated = twice(named)
  if (repeated !== undefined) refuse("elements", `two parts are named ${quote(repeated)}; give each its own name`)
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  if (layers.includes("")) refuse("elements", "put every part in a layer")
  if (layers.length < 2 || (advised !== true && layers.length > most))
    refuse(
      "elements",
      `a system takes ${advised === true ? "2 or more" : `2 to ${String(most)}`} layers, not ${String(layers.length)}`,
    )
  pastMost("elements", layers.length, most, {
    things: "layers",
    reads: "this drawing",
    fix: "Merge two neighbouring layers, or split the system over two slides.",
  })
  const crowded = layers.find((layer) => elements.filter((each) => each.layer.trim() === layer).length > across)
  if (crowded !== undefined) {
    if (advised !== true)
      refuse("elements", `${crowded} holds more than ${String(across)} parts: merge parts, or split the system`)
    advise(
      "elements",
      "block-count",
      `${quote(crowded)} holds more than the ${String(across)} parts a layer reads well with. Merge parts, or split the system.`,
    )
  }
  const clash = named.find((name) => layers.includes(name))
  if (clash !== undefined) refuse("elements", layerClash(clash, elements, [...named, ...layers]))
  return layers
}
