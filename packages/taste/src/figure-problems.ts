import { type Doom, type NodeId, deckOf, descendantsOf, propOf } from "@airdesign/doom"

import { BlockPropertyError } from "./tree/index.js"
import { definitionNamed } from "./catalog/index.js"
import {
  type FigureProblem as Found,
  figureProblems as checked,
  markSizes,
  readScene,
} from "./families/figures/index.js"
import { variablesOf } from "./variables/index.js"

export type FigureProblem = { readonly node: NodeId; readonly code: Found["code"]; readonly says: string }

const sceneKeys = ["camera", "pose", "groups", "parts"] as const

export function figureProblems(doom: Doom, slides: readonly NodeId[]): readonly FigureProblem[] {
  const props = definitionNamed("figure")?.props as Readonly<Record<string, { readonly default: unknown }>> | undefined
  if (props === undefined) return []
  const { theme, size, values } = deckOf(doom)
  const sizes = variablesOf(theme, size, values)
  const sized = { tail: Number(sizes[markSizes.tail]), dot: Number(sizes[markSizes.dot]) }
  return slides.flatMap((slide) =>
    descendantsOf(doom, slide).flatMap((node) => {
      const origin = propOf(node, "origin")
      if (origin?.block !== "figure" || propOf(node, "hidden") === true) return []
      const given = origin.props as Readonly<Record<string, unknown>>
      const raw = Object.fromEntries(sceneKeys.map((key) => [key, given[key] ?? props[key]!.default]))
      try {
        return checked(readScene(raw), sized).map(({ code, says }) => ({
          node: node.id,
          code,
          says,
        }))
      } catch (error) {
        if (error instanceof BlockPropertyError) return []
        throw error
      }
    }),
  )
}
