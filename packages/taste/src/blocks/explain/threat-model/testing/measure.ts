import { isText, type Layer } from "../../../../testing/layers.js"

const capInkEm = new Map([
  ["Geist", 742 / 1000],
  ["Inter", 1534 / 2048],
  ["Source Sans 3", 684 / 1000],
  ["IBM Plex Sans", 722 / 1000],
])

const nodesOf = (layers: readonly Layer[]) => layers.filter(({ name }) => name.startsWith("DFD node: "))

export const threatModel = {
  "threat-model-name-ink": (layers: readonly Layer[]) =>
    layers.filter(isText).flatMap(({ chars, fontSize, fontFamily }) => {
      const ratio = fontFamily === undefined ? undefined : capInkEm.get(fontFamily)
      return chars === "Order records" && ratio !== undefined ? [fontSize * ratio] : []
    }),
  "threat-model-link-gap": (layers: readonly Layer[]) => {
    const nodes = new Set(nodesOf(layers).map(({ id }) => id))
    return layers.flatMap(({ name, box, ends }) =>
      name.startsWith("Payload: ") && box.w > box.h && ends?.every((id) => nodes.has(id)) === true ? [box.w] : [],
    )
  },
  "threat-model-boundary-clearance": (layers: readonly Layer[]) => {
    const nodes = nodesOf(layers)
    return layers
      .filter(({ name }) => name.startsWith("Trust boundary: "))
      .flatMap(({ box }) => {
        const x = box.x + box.w / 2
        const left = nodes.filter((node) => node.box.x + node.box.w <= x).map((node) => x - node.box.x - node.box.w)
        const right = nodes.filter((node) => node.box.x >= x).map((node) => node.box.x - x)
        return [Math.min(...left), Math.min(...right)]
      })
  },
}
