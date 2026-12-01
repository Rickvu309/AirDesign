import { isText, type Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

export const references = {
  "references-exhibit-proportion": (layers: readonly Layer[]) => {
    const exhibit = layers.find(({ name }) => name === "Bibliography")
    return exhibit === undefined ? [] : [exhibit.box.w / exhibit.box.h]
  },
  "references-hanging-indent": (layers: readonly Layer[]) =>
    itemsOf(layers.filter(isText), "Citation text").flatMap((entry) => {
      const number = layers.find(({ name }) => name === entry.name.replace("Citation text", "Citation number"))
      return number === undefined || entry.lines < 2 ? [] : [(entry.box.x - number.box.x) / entry.fontSize]
    }),
}
