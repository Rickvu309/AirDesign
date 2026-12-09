import { type Doom, type NodeId, descendantsOf, propOf } from "@airdesign/doom"

export type PlaceholderProblem = { readonly node: NodeId; readonly code: "placeholder"; readonly words: string }

const placeholders = [
  /\[[^\]\n]*\b(?:to be|insert|placeholder|TBD|TBC|confirm\w*|fill in)\b[^\]\n]*\]/iu,
  /\b(?:sources?|notes?):\s*\[[^\]\n]*\p{L}{2}[^\]\n]*\]/iu,
  /\b(?:TBD|TBC)\b/u,
  /\blorem ipsum\b/iu,
  /(?<![\p{L}\p{N}])(?:[$€£]\s?X{2,}|X{2,}(?:[.,]X+)?\s?%|X+[.,]X+)(?![\p{L}\p{N}])/u,
]

export function placeholderProblems(doom: Doom, slides: readonly NodeId[]): readonly PlaceholderProblem[] {
  return slides.flatMap((slide) =>
    descendantsOf(doom, slide).flatMap((node) => {
      const chars = propOf(node, "text")?.chars
      if (chars === undefined || propOf(node, "hidden") === true) return []
      const words = placeholders.map((each) => each.exec(chars)?.[0]).find((each) => each !== undefined)
      return words === undefined ? [] : [{ node: node.id, code: "placeholder" as const, words }]
    }),
  )
}
