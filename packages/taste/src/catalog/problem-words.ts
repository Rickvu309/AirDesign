import { deckProduct, type Doom, type LayoutProblem, type NodeId, type Product, propOf } from "@airdesign/doom"
import type { LineProblem } from "../line-problems.js"
import { quote } from "../tree/index.js"

export const px = (value: number) => `${String(Math.ceil(value))} px`

const sheet = { deck: "slide", page: "page", motion: "shot" } as const satisfies Readonly<Record<Product, string>>

function layerName(fold: Doom, id: NodeId): string {
  const name = propOf(fold.nodes.get(id), "name")
  return name === undefined || name === "" ? "a layer" : `${quote(name)}`
}

type ContentProblem = Exclude<LayoutProblem, { readonly code: "low-contrast" | "small-text" | "safe-area" }>

export const causedByContent = (problem: LayoutProblem): problem is ContentProblem =>
  problem.code !== "low-contrast" && problem.code !== "small-text" && problem.code !== "safe-area"

export function problemWords(fold: Doom, problem: ContentProblem | LineProblem): string {
  const it = layerName(fold, problem.node)
  switch (problem.code) {
    case "overflow":
      return problem.ellipsis === undefined
        ? `the words in ${it} need ${px(problem.need)} of ${problem.side === "w" ? "width" : "height"} and it holds ${px(problem.room)}`
        : `the words in ${it} are cut short to fit`
    case "overlap":
      return `${it} overlaps ${layerName(fold, problem.with)}`
    case "line-crosses-text":
      if (problem.with === problem.node)
        return problem.part === "bar"
          ? `a segment of ${it} crowds its own label`
          : `the arrowhead on ${it} crowds its own label`
      if (problem.part === "bar") return `${layerName(fold, problem.with)} crowds the label on ${it}`
      return `${layerName(fold, problem.with)} crosses ${it}`
    case "line-behind-box":
      return `${it} runs through ${layerName(fold, problem.with)}`
    case "line-crossing":
      return `${it} crosses ${layerName(fold, problem.with)}`
    case "line-bends":
      return `${it} bends ${String(problem.count)} times and can bend at most twice`
    case "line-corner":
      return `${it} joins ${layerName(fold, problem.with)} at a corner`
    case "rule-crosses-text":
      return `${layerName(fold, problem.with)} runs through ${it}`
    case "off-slide":
      return `${it} runs past the ${sheet[deckProduct(fold)]}'s edge`
    case "lone-word":
      return `${it} leaves one word alone on its last line`
    case "broken-word":
      return `${it} breaks ${quote(problem.word)} across two lines`
  }
}
