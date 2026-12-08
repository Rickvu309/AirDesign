import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

type Pair = { readonly box: Layer; readonly words: Layer }

function marked(layers: readonly Layer[]): readonly Pair[] {
  const childrenOf = (parent: Layer, name: string) =>
    layers.filter((each) => each.parent === parent.id && each.name === name)
  return itemsOf(layers, "Check").flatMap((row) => {
    const box = childrenOf(row, "Mark").flatMap((mark) => childrenOf(mark, "Box"))[0]
    const words = childrenOf(row, "Item").flatMap((item) => childrenOf(item, "Check"))[0]
    return box === undefined || words === undefined || !isText(words) ? [] : [{ box, words }]
  })
}

export const checklist = {
  "checklist-box-to-text": (layers: readonly Layer[]) =>
    marked(layers).map(({ box, words }) => box.box.w / words.fontSize!),
  "checklist-gap-to-text": (layers: readonly Layer[]) =>
    marked(layers).map(({ box, words }) => (words.box.x - (box.box.x + box.box.w)) / words.fontSize!),
}
