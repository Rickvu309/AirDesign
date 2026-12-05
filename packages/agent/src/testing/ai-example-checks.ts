import * as doom from "@airdesign/doom"
import { blockOf } from "@airdesign/taste"

export const blockInsert = (block: string, slide: string, props: Readonly<Record<string, unknown>> = {}) => `
const v = variables({})
insert({ kind: "block", block: "${block}", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(props)} })`

export function sampleOf(block: string, key: "elements" | "links"): readonly Record<string, string>[] {
  const sample = blockOf(block)?.props[key]?.default
  if (!Array.isArray(sample)) throw new Error(`The ${block} eval needs the sample ${key}`)
  return sample as readonly Record<string, string>[]
}

const onDeck = (end: doom.Doom) => [...end.nodes.values()].filter((node) => doom.onDeck(end.nodes, node.id))
export const texts = (end: doom.Doom) => onDeck(end).map((node) => doom.propOf(node, "text")?.chars ?? "")
export const lineLabels = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const text = doom.propOf(node, "text")?.chars ?? ""
    return doom.propOf(node, "geometry")?.kind === "line" && text !== "" ? [text] : []
  })
export const icons = (end: doom.Doom) =>
  onDeck(end).flatMap((node) => {
    const geometry = doom.propOf(node, "geometry")
    return geometry?.kind === "icon" ? [geometry.name] : []
  })
