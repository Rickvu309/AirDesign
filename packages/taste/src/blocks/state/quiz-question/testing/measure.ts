import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const percent = 100

export const quizQuestion = {
  "quiz-question-choice-indent": (layers: readonly Layer[]) =>
    itemsOf(layers, "Choice").flatMap(({ id }) => {
      const letter = layers.find((layer) => layer.parent === id && layer.name === "Letter")
      const option = layers.find((layer) => layer.parent === id && layer.name === "Option")
      return letter === undefined || option === undefined || !isText(option)
        ? []
        : [((option.box.x - letter.box.x) / option.fontSize) * percent]
    }),
}
