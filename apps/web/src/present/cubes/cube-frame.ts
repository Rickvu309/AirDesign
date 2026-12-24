import * as doom from "@airdesign/doom"
import { sketchAt } from "@airdesign/taste"
import { boxIn } from "@/lib/layer-box"
import type { Scene } from "@/present/cubes/cube-motion"

const cubeBlock = "cubes"

export type ShownSlide = { readonly view: doom.Doom; readonly slide: doom.NodeId }
export type CubeFrame = {
  readonly block: doom.NodeId
  readonly frame: doom.NodeId
  readonly drawn: readonly doom.NodeId[]
  readonly said: readonly doom.NodeId[]
}

function plain(view: doom.Doom, from: doom.NodeId, slide: doom.NodeId): boolean {
  for (let at: doom.NodeId | undefined = from; at !== undefined && at !== slide;) {
    const node = view.nodes.get(at)
    const box = doom.propOf(node, "box")
    if (box !== undefined && (box.rotation !== 0 || box.flipH || box.flipV)) return false
    if ((doom.propOf(node, "opacity") ?? 1) !== 1 || doom.propOf(node, "hidden") === true) return false
    at = doom.propOf(node, "parent")?.id
  }
  return true
}

const isDrawn = (node: doom.Node) => doom.propOf(node, "geometry")?.kind === "path"

const untouched = (node: doom.Node) =>
  doom.propOf(node, "hidden") !== true && Object.keys(doom.propOf(node, "hand") ?? {}).length === 0

export function cubeFrame({ view, slide }: ShownSlide): CubeFrame | undefined {
  for (const node of doom.descendantsOf(view, slide)) {
    if (doom.propOf(node, "origin")?.block !== cubeBlock) continue
    const block = node.id
    const frame = doom.childrenOf(view, block).find((each) => doom.propOf(each, "layout")?.mode === "plot")
    if (frame === undefined || !plain(view, frame.id, slide)) continue
    const parts = doom.childrenOf(view, frame.id)
    const drawn = parts.filter(isDrawn)
    if (drawn.length === 0 || !drawn.every(untouched)) continue
    const said = parts.filter((each) => !isDrawn(each))
    return { block, frame: frame.id, drawn: drawn.map(({ id }) => id), said: said.map(({ id }) => id) }
  }
  return undefined
}

export function cubeMark({ view, slide }: ShownSlide): string {
  const found = cubeFrame({ view, slide })
  if (found === undefined) return `${slide} still`
  const { props } = doom.propOf(view.nodes.get(found.block), "origin")!
  const place = [found.block, found.frame].map((id) => doom.propOf(view.nodes.get(id), "box"))
  return JSON.stringify([slide, found, props, place, doom.deckOf(view).theme])
}

const layerOf = (layer: ParentNode, id: doom.NodeId) =>
  layer.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`)

export function sceneOf({ view }: ShownSlide, { block, frame }: CubeFrame, layer: HTMLElement): Scene | undefined {
  const origin = doom.propOf(view.nodes.get(block), "origin")
  const drawn = layerOf(layer, frame)
  if (origin === undefined || drawn === null) return undefined
  const { x, y, width, height } = boxIn(drawn, layer)
  if (width === 0) return undefined
  const sketch = sketchAt(origin, doom.deckOf(view), { w: width, h: height })?.cubes
  return sketch === undefined ? undefined : { sketch, placed: { view: sketch.view, x, y } }
}

export function faded(layer: HTMLElement, ids: readonly doom.NodeId[], from: number, to: number, ms = 0): () => void {
  const played = ids.flatMap((id) => {
    const node = layerOf(layer, id)
    if (node === null || typeof node.animate !== "function") return []
    return [node.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: "ease-out", fill: "both" })]
  })
  return () => {
    for (const each of played) each.cancel()
  }
}
