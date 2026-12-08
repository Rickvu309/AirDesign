import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const statement = (layers: readonly Layer[]) => layers.filter(isText).filter(({ name }) => name === "Statement")
const reasons = (layers: readonly Layer[]) => itemsOf(layers.filter(isText), "Reason")

export const recommendation = {
  "recommendation-reasons": (layers: readonly Layer[]) => [reasons(layers).length],
  "recommendation-words": (layers: readonly Layer[]) =>
    statement(layers).map(({ chars }) => chars.split(/\s+/).filter((word) => word !== "").length),
  "recommendation-size-ratio": (layers: readonly Layer[]) =>
    statement(layers).flatMap(({ fontSize }) => reasons(layers).map((reason) => fontSize / reason.fontSize)),
}
