import { isText, type Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

const percent = 100

export const learningObjectives = {
  "learning-objectives-hanging-indent": (layers: readonly Layer[]) =>
    itemsOf(layers, "Objective")
      .filter(isText)
      .flatMap(({ listIndents, fontSize }) => (listIndents ?? []).map((indent) => (indent / fontSize) * percent)),
}
