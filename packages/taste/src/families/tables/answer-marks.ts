import { BlockPropertyError } from "../../block-props.js"
import type { Child } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { states } from "../../parts/status-mark.js"

export const answers = ["has", "partly", "lacks", "unknown"] as const
export type Answer = (typeof answers)[number]
export type AnswerWords = Readonly<Record<Answer, string>>

const said: Readonly<Record<string, Answer>> = {
  yes: "has",
  "+": "has",
  "✓": "has",
  partly: "partly",
  "~": "partly",
  no: "lacks",
  "-": "lacks",
  "−": "lacks",
  "✗": "lacks",
  "": "unknown",
  "?": "unknown",
  "—": "unknown",
}

const status: Readonly<Record<Answer, (typeof states)[number]>> = {
  has: "positive",
  partly: "caution",
  lacks: "negative",
  unknown: "neutral",
}

const properties = (answer: Answer, size: "regular" | "small") => ({
  state: status[answer],
  treatment: "rating-glyph",
  size,
})

export const answerOf = (cell: string): Answer | undefined => said[cell.trim().toLowerCase()]

export function readAnswer(block: string, field: string, cell: string): Answer {
  const answer = answerOf(cell)
  if (answer === undefined)
    throw new BlockPropertyError(
      field,
      `${block}: a mark reads yes, partly or no, or stays empty while the answer is not known, not ${JSON.stringify(cell)}.`,
    )
  return answer
}

export function answerMark(kit: Kit, answer: Answer, size: "regular" | "small" = "regular"): Child {
  return kit.part("status-mark", { name: "Mark", ...properties(answer, size) })
}

export function answerKey(kit: Kit, shown: readonly Answer[], words: AnswerWords): Child {
  return kit.part(
    "legend",
    {
      entries: answers
        .filter((answer) => shown.includes(answer))
        .map((answer) => ({
          part: "status-mark",
          words: words[answer],
          labelEmphasis: "muted",
          props: properties(answer, "small"),
        })),
      sampleSize: "native",
      spacing: "answer",
    },
    { sizing: { w: "fill", h: "hug" } },
  )
}
