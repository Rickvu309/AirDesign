import { boxIn } from "@/lib/layer-box"
import { layerFrames } from "@/present/slide-transition"
import type { LayerPairs } from "@airdesign/render/morph-pairs"

function layerIn(root: HTMLElement, node: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-node="${CSS.escape(node)}"]`)
}

export function morphLayers(
  outgoing: HTMLElement,
  incoming: HTMLElement,
  above: HTMLElement,
  pairs: LayerPairs,
  timing: { readonly duration: number; readonly easing: string },
): () => void {
  const hidden: HTMLElement[] = []
  const moving: Animation[] = []
  for (const [from, to] of pairs) {
    const before = layerIn(outgoing, from)
    const after = layerIn(incoming, to)
    if (before === null || after === null) continue
    const start = boxIn(before, outgoing)
    const end = boxIn(after, incoming)
    const copy = after.cloneNode(true)
    if (!(copy instanceof HTMLElement)) continue
    Object.assign(copy.style, {
      left: `${String(end.x)}px`,
      top: `${String(end.y)}px`,
      position: "absolute",
      pointerEvents: "none",
    })
    copy.removeAttribute("data-node")
    copy.setAttribute("data-present-moving", to)
    above.append(copy)
    for (const each of [before, after]) {
      each.style.visibility = "hidden"
      hidden.push(each)
    }
    moving.push(copy.animate([...layerFrames(start, end)], { ...timing, fill: "both" }))
  }
  return () => {
    for (const each of moving) each.cancel()
    above.replaceChildren()
    for (const each of hidden) each.style.visibility = ""
  }
}
