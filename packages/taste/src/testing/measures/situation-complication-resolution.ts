import { isText, type Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

export const situationComplicationResolution = {
  "scr-parts": (layers: readonly Layer[]) => [itemsOf(layers, "Part").length],
  "scr-label-ratio": (layers: readonly Layer[]) =>
    itemsOf(layers, "Label")
      .filter(isText)
      .flatMap((label) => {
        const said = layers.find(({ name }) => name === label.name.replace("Label: ", "Text: "))
        return said === undefined || !isText(said) ? [] : [label.fontSize / said.fontSize]
      }),
}
