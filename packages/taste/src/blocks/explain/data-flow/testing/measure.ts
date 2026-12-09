import { isText, type Layer } from "../../../../testing/layers.js"

const customerInkEm = new Map([
  ["Geist", 742 / 1000],
  ["Inter", 1534 / 2048],
  ["Source Sans 3", 684 / 1000],
  ["IBM Plex Sans", 722 / 1000],
])

export const dataFlow = {
  "data-flow-name-ink": (layers: readonly Layer[]) =>
    layers.filter(isText).flatMap(({ chars, fontSize, fontFamily }) => {
      const ratio = fontFamily === undefined ? undefined : customerInkEm.get(fontFamily)
      return chars === "Customer" && ratio !== undefined ? [fontSize * ratio] : []
    }),
  "data-flow-link-gap": (layers: readonly Layer[]) => {
    const nodes = new Set(layers.filter(({ name }) => name.startsWith("DFD node: ")).map(({ id }) => id))
    return layers.flatMap(({ name, box, ends }) =>
      name.startsWith("Payload: ") && ends?.every((id) => nodes.has(id)) === true ? [Math.max(box.w, box.h)] : [],
    )
  },
}
