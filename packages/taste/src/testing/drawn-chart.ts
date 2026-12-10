import * as doom from "@airdesign/doom"

import { block, formats, problemRules, styles } from "../index.js"

export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const estimate = doom.measureWith({})
export const right = (box: Box) => box.x + box.w
export const bottom = (box: Box) => box.y + box.h
export const middle = (box: Box) => box.y + box.h / 2
export const centre = (box: Box) => box.x + box.w / 2
export const bold = (text: doom.Text) => text.spans.some((span) => span.bold === true)
export const accent = { kind: "solid", color: { var: "accent1" } }

export function drawn(name: string, props: object, style = "consulting", w?: number) {
  const { theme } = styles.find(({ id }) => id === style)!
  const { size } = formats[0]!
  const tree = block(name, props, { theme, size, room: w === undefined ? {} : { w } })
  const placed: typeof tree =
    w === undefined
      ? tree
      : ({
          ...tree,
          props: { ...(tree.props as object), box: { ...(tree.props as { box: object }).box, w } },
        } as typeof tree)
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [placed] }],
  })
  const slide = grown.slides[0]!
  const boxes = doom.solveLayout(grown.doom, slide, estimate)
  const plot = grown.ids.Plot!
  const node = (layer: string) => grown.doom.nodes.get(grown.ids[layer]!)
  return {
    has: (layer: string) => grown.ids[layer] !== undefined,
    at: (layer: string): Box => boxes.get(grown.ids[layer]!)!,
    plot: (): Box => boxes.get(plot)!,
    text: (layer: string) => doom.propOf(node(layer)!, "text")!,
    fill: (layer: string) => doom.propOf(node(layer)!, "fills")?.[0],
    path: (layer: string) => {
      const geometry = doom.propOf(node(layer)!, "geometry")
      return geometry?.kind === "path" ? geometry.d : ""
    },
    opacity: (layer: string) => doom.propOf(node(layer)!, "opacity"),
    problems: () => doom.layoutProblems(grown.doom, [slide], estimate, problemRules),
    node: (layer: string) => node(layer) as (doom.Node & { readonly stroke?: unknown }) | undefined,
    order: (layer: string) => doom.childrenOf(grown.doom, plot).findIndex(({ id }) => id === grown.ids[layer]),
  }
}
