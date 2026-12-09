import { isText, type Layer } from "../layers.js"

export const capitalInk: Readonly<Record<string, Readonly<Record<"L" | "C", number>>>> = {
  Geist: { L: 0.71, C: 0.742 },
  Inter: { L: 0.7275390625, C: 0.7509765625 },
  "Source Sans 3": { L: 0.6517601465, C: 0.6757601465 },
  "IBM Plex Sans": { L: 0.698, C: 0.722 },
}

export function serviceNameInk(
  layers: readonly Layer[],
  name: string,
  capital: "L" | "C",
  slide: { readonly w: number; readonly h: number },
) {
  const label = layers
    .filter(isText)
    .find((layer) => (layer.name === name || layer.name === `${name} words`) && layer.chars.split("\n").includes(name))
  const ink = capitalInk[label?.fontFamily ?? ""]?.[capital]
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
