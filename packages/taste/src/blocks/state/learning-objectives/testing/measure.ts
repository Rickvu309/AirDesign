import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const percent = 100

export const learningObjectives = {
  "learning-objectives-hanging-indent": (layers: readonly Layer[]) =>
    itemsOf(layers, "Objective")
      .filter(isText)
      .flatMap(({ listIndents, fontSize }) => (listIndents ?? []).map((indent) => (indent / fontSize) * percent)),
}
