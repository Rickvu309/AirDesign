import { isText, type Layer } from "../../../../testing/layers.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length
const boxOf = (layers: readonly Layer[]) => layers.find(({ name }) => name === "Callout box")
const noteOf = (layers: readonly Layer[]) => layers.filter(isText).filter(({ name }) => name === "Note")

export const calloutBox = {
  "cb-width-share": (layers: readonly Layer[], slide: { readonly w: number }) => {
    const box = boxOf(layers)
    return box === undefined ? [] : [(box.box.w / slide.w) * 100]
  },
  "cb-text-size": (layers: readonly Layer[]) => noteOf(layers).map(({ fontSize }) => fontSize),
  "cb-words": (layers: readonly Layer[]) => noteOf(layers).map(({ chars }) => wordsIn(chars)),
  "cb-inset-ratio": (layers: readonly Layer[]) => {
    const box = boxOf(layers)
    const words = layers.find(({ name }) => name === "Words")
    if (box === undefined || words === undefined) return []
    return noteOf(layers).map(({ fontSize }) => (words.box.x - box.box.x) / fontSize)
  },
}
