import { textLayer } from "./text-layer.js"

export function nodeDetailText(words: Parameters<typeof textLayer>[0], inset: `{${string}}`) {
  return textLayer(words, { style: "caption", alignV: "center", inset })
}
