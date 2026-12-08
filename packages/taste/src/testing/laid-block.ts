import * as doom from "@airdesign/doom"

import { block } from "../catalog/index.js"
import { lineProblems } from "../line-problems.js"
import { problemRules } from "../problem-rules.js"
import { styles } from "../variables/index.js"
import { formats } from "../variables/index.js"

const measure = doom.measureWith({})
export const wide = formats.find(({ name }) => name === "wide")!
export const deck = { theme: styles.find(({ id }) => id === "consulting")!.theme, size: wide.size }

type Laid = {
  readonly problems: readonly unknown[]
  readonly names: readonly string[]
  readonly boxes: ReadonlyMap<
    string,
    { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  >
  readonly texts: readonly (readonly { readonly size: number }[])[]
}

export function laidBlock(name: string, props: unknown, on: Parameters<typeof block>[2] = deck): Laid {
  const tree = block(name, props, on)
  const grown = doom.doomFromTree({ ...on, slides: [{ children: [tree] }] })
  const slide = grown.slides[0]!
  const layers = doom.resolveSlide(grown.doom, slide, measure)
  const flat: doom.Resolved[] = []
  const walk = (layer: doom.Resolved) => {
    flat.push(layer)
    for (const child of layer.children ?? []) walk(child)
  }
  layers.forEach(walk)
  const nameOf = (layer: doom.Resolved) => doom.propOf(grown.doom.nodes.get(doom.readNodeId(layer.id)!), "name") ?? ""
  return {
    problems: [
      ...doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules),
      ...lineProblems(grown.doom, layers),
    ],
    names: flat.map(nameOf),
    boxes: new Map(flat.map((layer) => [nameOf(layer), layer.box] as const)),
    texts: flat.flatMap(({ text }) => (text === null ? [] : [text.lines.flatMap(({ runs }) => runs)])),
  }
}
