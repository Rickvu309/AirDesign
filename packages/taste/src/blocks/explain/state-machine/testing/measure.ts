import { isText, type Layer } from "../../../../testing/layers.js"

const slideFit = { w: 1920, h: 1080 }
const capHeight = 0.71

export const stateMachine = {
  "state-machine-name-ink": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const sample = layers.find(({ name }) => name === "State name: requires_capture")
    return sample === undefined || !isText(sample)
      ? []
      : [sample.fontSize * capHeight * Math.min(slideFit.w / slide.w, slideFit.h / slide.h)]
  },
  "state-machine-link-gap": (layers: readonly Layer[]) => {
    const stateBoxes = new Map(
      layers.filter(({ name }) => name.startsWith("State: ")).map((state) => [state.id, state]),
    )
    const nameSizes = new Map(layers.filter(isText).map(({ name, fontSize }) => [name, fontSize]))
    return layers.flatMap(({ ends }) => {
      if (ends === undefined || ends[0] === ends[1]) return []
      const start = stateBoxes.get(ends[0])
      const end = stateBoxes.get(ends[1])
      if (start === undefined || end === undefined) return []
      const first = start.box
      const last = end.box
      const fontSize = nameSizes.get(start.name.replace("State: ", "State name: "))
      if (fontSize === undefined) return []
      const across = Math.max(first.x, last.x) - Math.min(first.x + first.w, last.x + last.w)
      const down = Math.max(first.y, last.y) - Math.min(first.y + first.h, last.y + last.h)
      return [Math.max(across, down) / fontSize]
    })
  },
}
