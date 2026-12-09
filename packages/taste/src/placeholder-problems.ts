import { type Doom, type NodeId, descendantsOf, propOf } from "@airdesign/doom"

export type PlaceholderProblem = { readonly node: NodeId; readonly code: "placeholder"; readonly words: string }

const unfinished = String.raw`to be (?:confirmed|added|decided|determined|updated|provided|completed|written|filled in|defined|agreed|announced|sourced|replaced|checked|verified)|insert\b|placeholder|TBD|TBC|fill in|your\b[^\]\n]*\bhere`
const unit = String.raw`[KMB]n?|bn`

const placeholders = [
  new RegExp(String.raw`\[(?!\s*["'\x60])[^\]\n]*\b(?:${unfinished})\b[^\]\n]*\]`, "iu"),
  /(?<!(?:\/\/|#|--|\/\*)[^\n]*)\bTODO\b/u,
  /^\s*to-?do\s*:/imu,
  /\blorem\b/iu,
  /^\s*(?:sources?|notes?)\s*:\s*(?:\.{2,}|…|TBD|TBC|X+)\s*\.?\s*$/imu,
  new RegExp(
    String.raw`(?<![\p{L}\p{N}])(?:[$€£]\s?(?:[Xx]+[.,][Xx]+|X{2,}|X(?=\s?(?:${unit})\b))(?:\s?(?:${unit}))?|[Xx]+[.,][Xx]+\s?%|[Xx]{2,}\s?%)(?![\p{L}\p{N}])`,
    "u",
  ),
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
