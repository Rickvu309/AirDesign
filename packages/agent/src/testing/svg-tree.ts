import * as doom from "@airdesign/doom"
import { canvas } from "./draw-canvas.js"

export type Drawn = {
  readonly type: string
  readonly name?: string
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly props: Partial<doom.Props>
  readonly children: readonly Drawn[]
}

const round = (value: number) => Math.round(value * 1000) / 1000

export async function svgTree(svg: string) {
  const { run, view } = await canvas()
  const answer = await run("draw({parent, svg: " + JSON.stringify(svg) + "})")
  const tree = (node: doom.Node): Drawn => {
    const { x, y, w, h } = doom.propOf(node, "box")!
    return {
      type: node.type,
      ...(node.name === undefined ? {} : { name: node.name }),
      box: { x: round(x), y: round(y), w: round(w), h: round(h) },
      props: node as Partial<doom.Props>,
      children: doom.childrenOf(view(), node.id).map(tree),
    }
  }
  const result = answer.fields.result as { id?: string; skipped?: readonly { at: string; note: string }[] } | undefined
  return {
    answer,
    top: result?.id === undefined ? undefined : tree(view().nodes.get(result.id as doom.NodeId)!),
    notes: (result?.skipped ?? []).map((skip) => skip.note),
  }
}
