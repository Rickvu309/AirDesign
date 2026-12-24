import { type Doom, type NodeId, deckOf, descendantsOf, propOf } from "@airdesign/doom"

import { BlockPropertyError, quote } from "./tree/index.js"
import { definitionNamed } from "./catalog/index.js"
import { wordsFor } from "./catalog/page-refusal.js"
import {
  type FigureProblem as Found,
  figureProblems as checked,
  markSizes,
  printFallbacks,
  readScene,
} from "./families/figures/index.js"
import { type DrawingSmall, drawingSmall } from "./drawing-small.js"
import { type RoughDrawing, roughDrawings } from "./rough-drawings.js"
import { studioProblems } from "./studio-problems.js"
import { pinPointProblems } from "./studio-pin-problems.js"
import { variablesOf } from "./variables/index.js"

export type FigureProblem = {
  readonly node: NodeId
  readonly code: Found["code"] | DrawingSmall["code"] | RoughDrawing["code"]
  readonly says: string
}

const isPin = (pin: unknown): pin is { readonly on: string; readonly label: string } =>
  typeof pin === "object" && pin !== null && typeof (pin as { on?: unknown }).on === "string"

function hiddenLabels(
  doom: Doom,
  figure: NodeId,
  pins: unknown,
  told: ReadonlySet<string> = new Set(),
): readonly FigureProblem[] {
  const names = new Set(descendantsOf(doom, figure).map((each) => propOf(each, "name")))
  if (!Array.isArray(pins) || names.has("Pins")) return []
  return pins.filter(isPin).flatMap(({ on, label }) =>
    names.has(`Label: ${on}`) || told.has(on)
      ? []
      : [
          {
            node: figure,
            code: "figure-label-hidden" as const,
            says: `${quote(on)} is hidden or seen edge-on at this angle, so its label ${quote(label)} is not drawn. Turn the camera until ${quote(on)} shows, or name a part the reader can see.`,
          },
        ],
  )
}

const sceneKeys = ["camera", "pose", "groups", "parts", "pins"] as const

function titleOf(doom: Doom, slide: NodeId): string {
  return descendantsOf(doom, slide)
    .flatMap((node) => {
      const text = propOf(node, "text")
      return text?.style === "title" || text?.style === "display" ? [text.chars] : []
    })
    .join(" ")
}

function smallDrawings(doom: Doom, slides: readonly NodeId[]): readonly FigureProblem[] {
  const { theme, size, values } = deckOf(doom)
  const sizes = variablesOf(theme, size, values)
  const number = (name: string) => Number(sizes[name])
  const top = number("layout.region.body.y")
  const bottom = number("layout.slide.h") - number("layout.region.title.y")
  const page = {
    body: { w: number("layout.region.body.w"), h: number("layout.region.body.h") },
    space: { x: number("layout.margin.side"), y: top, w: number("layout.region.body.w"), h: bottom - top },
    gap: number("gap.group"),
  }
  return slides.flatMap((slide) => (doom.nodes.get(slide)?.type === "slide" ? drawingSmall(doom, slide, page) : []))
}

export function figureProblems(doom: Doom, slides: readonly NodeId[]): readonly FigureProblem[] {
  const { size } = deckOf(doom)
  return [...smallDrawings(doom, slides), ...figureFaults(doom, slides), ...roughDrawings(doom, slides)].map(
    (found) => ({
      ...found,
      says: wordsFor(size, found.says),
    }),
  )
}

function figureFaults(doom: Doom, slides: readonly NodeId[]): readonly FigureProblem[] {
  const figures = slides.flatMap((slide) =>
    descendantsOf(doom, slide)
      .filter((node) => propOf(node, "origin")?.block === "figure" && propOf(node, "hidden") !== true)
      .map((node) => ({ node, slide })),
  )
  const props = definitionNamed("figure")?.props as Readonly<Record<string, { readonly default: unknown }>> | undefined
  if (figures.length === 0 || props === undefined) return []
  const { theme, size, values } = deckOf(doom)
  const sizes = variablesOf(theme, size, values)
  const sized = { tail: Number(sizes[markSizes.tail]), dot: Number(sizes[markSizes.dot]) }
  return figures.flatMap(({ node, slide }) => {
    const given = propOf(node, "origin")!.props as Readonly<Record<string, unknown>>
    if (given.studio && typeof given.studio === "object" && Object.keys(given.studio).length) {
      const studio = studioProblems(doom, node, {
        ...Object.fromEntries(Object.entries(props).map(([key, { default: value }]) => [key, value])),
        ...given,
      })
      return [
        ...studio.map(({ code, says }) => ({ node: node.id, code, says })),
        ...hiddenLabels(doom, node.id, given.pins, new Set(studio.flatMap(({ on }) => (on === undefined ? [] : [on])))),
        ...pinPointProblems(node.id, given, props),
        ...printFallbacks(given.parts).map(({ part, text, font, drawnIn }) => ({
          node: node.id,
          code: "figure-print-font" as const,
          says: `${quote(part)} prints ${quote(text)} in ${drawnIn}, because studio prints hold outlines only for Geist, Source Serif 4 and Source Code Pro, not ${font}. Set its font to ${quote(drawnIn)}.`,
        })),
      ]
    }
    const raw = Object.fromEntries(sceneKeys.map((key) => [key, given[key] ?? props[key]!.default]))
    const title = [titleOf(doom, slide), given.title].filter((each) => typeof each === "string").join(" ")
    try {
      return [
        ...checked(readScene(raw), sized, { work: 0 }, title).map(({ code, says }) => ({ node: node.id, code, says })),
        ...hiddenLabels(doom, node.id, given.pins),
      ]
    } catch (error) {
      if (error instanceof BlockPropertyError) return []
      throw error
    }
  })
}
