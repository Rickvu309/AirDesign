import { isText, type Layer } from "../layers.js"

export const capitalInk: Readonly<Record<string, Readonly<Record<"L" | "C", number>>>> = {
  Geist: { L: 0.71, C: 0.742 },
  Inter: { L: 0.7275390625, C: 0.7509765625 },
  "Source Sans 3": { L: 0.6517601465, C: 0.6757601465 },
  "IBM Plex Sans": { L: 0.698, C: 0.722 },
  "Source Serif 4": { L: 0.67, C: 0.694 },
}

export function serviceNameInk(
  layers: readonly Layer[],
  name: string,
  capital: "L" | "C",
  slide: { readonly w: number; readonly h: number },
) {
  const label = layers
    .filter(isText)
    .find(
      (layer) => [name, `${name} words`, `${name} name`].includes(layer.name) && layer.chars.split("\n").includes(name),
    )
  const family = (label?.fontFamily ?? "").replace(/ (?:Medium|SemiBold|Bold)$/u, "")
  const ink = capitalInk[family]?.[capital]
  return label === undefined || ink === undefined
    ? []
    : [label.fontSize * ink * Math.min(1920 / slide.w, 1080 / slide.h)]
}

export function serviceGaps(layers: readonly Layer[], names: readonly string[]) {
  const boxes = names.map((name) => layers.find((layer) => layer.name === name)?.box)
  return boxes.slice(1).flatMap((box, at) => {
    const previous = boxes[at]
    return box === undefined || previous === undefined ? [] : [box.x - previous.x - previous.w]
  })
}
