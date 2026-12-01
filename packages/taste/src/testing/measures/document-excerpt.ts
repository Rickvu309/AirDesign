import type { Layer } from "../layers.js"
import { envelope } from "./picture-envelope.js"

const enlargements = (layers: readonly Layer[]) => layers.filter(({ name }) => /^Passage: .+ enlargement$/.test(name))

export const documentExcerpt = {
  "document-excerpt-exhibit-proportion": (layers: readonly Layer[]) =>
    envelope([
      ...enlargements(layers),
      ...layers.filter(({ name }) => name === "Source page" || name === "Source locator"),
    ]),
  "document-excerpt-quote-width-ratio": (layers: readonly Layer[]) => {
    const page = layers.find(({ name }) => name === "Source page")
    return page === undefined ? [] : enlargements(layers).map(({ box }) => box.w / page.box.w)
  },
}
