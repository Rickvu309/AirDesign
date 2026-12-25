import type { NodeId } from "@airdesign/doom"

export const layerOf = (layer: ParentNode, id: NodeId) =>
  layer.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`)

export function faded(layer: HTMLElement, ids: readonly NodeId[], from: number, to: number, ms = 0): () => void {
  const played = ids.flatMap((id) => {
    const node = layerOf(layer, id)
    if (node === null || typeof node.animate !== "function") return []
    return [node.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: "ease-out", fill: "both" })]
  })
  return () => {
    for (const each of played) each.cancel()
  }
}
