import * as doom from "@airdesign/doom"
import { airaCopy, airaKeptLayerName } from "@/copy/aira-copy"

export type KeptKind = keyof typeof airaCopy.keptKinds

export type KindOf = (view: doom.Doom, id: doom.NodeId) => string

const wordsShown = 40

const keptKindByLayerKind: Readonly<Record<string, KeptKind>> = { line: "connector", path: "shape" }

export function layerKindOf(view: doom.Doom, id: doom.NodeId): string {
  const node = view.nodes.get(id)
  if (node === undefined) return "shape"
  const kind = doom.layerKind(node)
  return keptKindByLayerKind[kind] ?? kind
}

export function layerLabel(view: doom.Doom, id: doom.NodeId, kindOf: KindOf): string {
  const node = view.nodes.get(id)
  const name = doom.propOf(node, "name")
  if (typeof name === "string" && name.trim() !== "") return airaKeptLayerName(name.trim())
  const words = doom.propOf(node, "text")?.chars.split("\n")[0]?.trim() ?? ""
  if (words !== "")
    return airaKeptLayerName(words.length <= wordsShown ? words : `${words.slice(0, wordsShown).trimEnd()}…`)
  return airaCopy.keptKinds[kindOf(view, id) as KeptKind] ?? airaCopy.keptKinds.shape
}
