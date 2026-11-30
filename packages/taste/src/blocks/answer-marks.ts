import { BlockPropertyError } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { ratingLevels } from "../parts/rating.js"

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

const levels: Readonly<Record<Exclude<Answer, "unknown">, number>> = {
  has: ratingLevels,
  partly: ratingLevels / 2,
  lacks: 0,
}

const none = { t: 0, r: 0, b: 0, l: 0 } as const
const unknownMark = "—"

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
  return answer === "unknown"
    ? kit.part("label", { name: "Mark", text: unknownMark, size: "small", align: "center", fit: "hug" })
    : kit.part("rating", { name: "Mark", level: levels[answer], size })
}

export function answerKey(kit: Kit, shown: readonly Answer[], words: AnswerWords): Child {
  const used = answers.filter((answer) => shown.includes(answer))
  return {
    type: "frame",
    name: "Key",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{space.300}", padding: { ...none, b: "{space.200}" }, align: "center-left" },
    },
    children: used.map((answer) => ({
      type: "frame",
      name: `Key: ${words[answer]}`,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: { mode: "row", gap: "{space.100}", padding: none, align: "center-left" },
      },
      children: [
        answerMark(kit, answer, "small"),
        kit.part("label", { name: "Words", text: words[answer], size: "caption", fit: "hug", emphasis: "muted" }),
      ],
    })),
  }
}
