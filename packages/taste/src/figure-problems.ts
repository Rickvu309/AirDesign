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

const isPin = (pin: unknown): pin is { readonly on: string; readonly label: string } =>
  typeof pin === "object" && pin !== null && typeof (pin as { on?: unknown }).on === "string"

function hiddenLabels(doom: Doom, figure: NodeId, pins: unknown): readonly FigureProblem[] {
  const names = new Set(descendantsOf(doom, figure).map((each) => propOf(each, "name")))
  if (!Array.isArray(pins) || names.has("Pins")) return []
  return pins.filter(isPin).flatMap(({ on, label }) =>
    names.has(`Label: ${on}`)
      ? []
      : [
          {
            node: figure,
            code: "figure-label-hidden" as const,
            says: `"${on}" is hidden or seen edge-on at this angle, so its label "${label}" is not drawn. Turn the camera until "${on}" shows, or name a part the reader can see.`,
          },
        ],
  )
}

const sceneKeys = ["camera", "pose", "groups", "parts"] as const

export function figureProblems(doom: Doom, slides: readonly NodeId[]): readonly FigureProblem[] {
  const figures = slides.flatMap((slide) =>
    descendantsOf(doom, slide).filter(
      (node) => propOf(node, "origin")?.block === "figure" && propOf(node, "hidden") !== true,
    ),
  )
  const props = definitionNamed("figure")?.props as Readonly<Record<string, { readonly default: unknown }>> | undefined
  if (figures.length === 0 || props === undefined) return []
  const { theme, size, values } = deckOf(doom)
  const sizes = variablesOf(theme, size, values)
  const sized = { tail: Number(sizes[markSizes.tail]), dot: Number(sizes[markSizes.dot]) }
  return figures.flatMap((node) => {
    const given = propOf(node, "origin")!.props as Readonly<Record<string, unknown>>
    const raw = Object.fromEntries(sceneKeys.map((key) => [key, given[key] ?? props[key]!.default]))
    try {
      return [
        ...checked(readScene(raw), sized).map(({ code, says }) => ({ node: node.id, code, says })),
        ...hiddenLabels(doom, node.id, given.pins),
      ]
    } catch (error) {
      if (error instanceof BlockPropertyError) return []
      throw error
    }
  })
}
