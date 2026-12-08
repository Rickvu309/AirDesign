import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length
const answerOf = (layers: readonly Layer[], question: Layer) =>
  layers.filter(isText).find(({ name }) => name === question.name.replace("Question: ", "Answer: "))

export const questionsAndAnswers = {
  "qa-pairs": (layers: readonly Layer[]) => [itemsOf(layers, "Question").length],
  "qa-question-share": (layers: readonly Layer[]) => {
    const block = layers.find(({ name }) => name === "Questions and answers")
    return block === undefined ? [] : itemsOf(layers, "Asked").map(({ box }) => (box.w / block.box.w) * 100)
  },
  "qa-size-ratio": (layers: readonly Layer[]) =>
    itemsOf(layers, "Question")
      .filter(isText)
      .flatMap((question) => {
        const answer = answerOf(layers, question)
        return answer === undefined ? [] : [question.fontSize / answer.fontSize]
      }),
  "qa-answer-words-max": (layers: readonly Layer[]) => {
    const counts = itemsOf(layers, "Answer")
      .filter(isText)
      .map(({ chars }) => wordsIn(chars))
    return counts.length === 0 ? [] : [Math.max(...counts)]
  },
}
