import { isText, type Layer } from "../../../../testing/layers.js"
import { capitalInk } from "../../../../testing/measures/service-row.js"

const scale = (slide: { readonly w: number; readonly h: number }) => Math.min(1920 / slide.w, 1080 / slide.h)
const bandsOf = (layers: readonly Layer[]) =>
  layers.filter(({ name }) => /^Band: /u.test(name)).sort((one, other) => one.box.y - other.box.y)

export const referenceStack = {
  "reference-stack-element-name-ink": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const chip = layers.filter(isText).find(({ name }) => name.startsWith("Chip name: "))
    const ink = capitalInk[chip?.fontFamily ?? ""]?.L
    return chip === undefined || ink === undefined ? [] : [chip.fontSize * ink * scale(slide)]
  },
  "reference-stack-sampled-gap": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const bands = bandsOf(layers)
    return bands.slice(1).map((band, at) => (band.box.y - bands[at]!.box.y - bands[at]!.box.h) * scale(slide))
  },
  "reference-stack-zone-inset": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) =>
    bandsOf(layers).flatMap((band) => {
      const key = band.name.slice("Band: ".length)
      const name = layers.find((layer) => layer.name === `Band name: ${key}`)
      return name === undefined ? [] : [(name.box.x - band.box.x) * scale(slide)]
    }),
}
