import { isText, type Layer } from "../../../../testing/layers.js"
import { containerView } from "../../container-view/testing/measure.js"

const overlap = (low: number, high: number, otherLow: number, otherHigh: number) =>
  Math.min(high, otherHigh) - Math.max(low, otherLow) > 0

export const componentView = {
  "component-view-part-gap": (layers: readonly Layer[]) => {
    const boxOf = new Map(layers.map(({ id, box }) => [id, box]))
    const texts = layers.filter(isText)
    const sizeOf = new Map(texts.map(({ id, fontSize }) => [id, fontSize]))
    const sizeIn = (id: string) => {
      const card = boxOf.get(id)
      return (
        sizeOf.get(id) ??
        (card === undefined
          ? undefined
          : texts.find(
              ({ box }) =>
                box.x >= card.x &&
                box.y >= card.y &&
                box.x + box.w <= card.x + card.w &&
                box.y + box.h <= card.y + card.h,
            )?.fontSize)
      )
    }
    const inside = (id: string) => {
      const box = boxOf.get(id)
      return (
        box !== undefined &&
        layers.some(
          ({ dash, box: frame }) =>
            dash === "dash" &&
            box.x >= frame.x &&
            box.y >= frame.y &&
            box.x + box.w <= frame.x + frame.w &&
            box.y + box.h <= frame.y + frame.h,
        )
      )
    }
    return layers.flatMap(({ ends }) => {
      if (ends === undefined || !inside(ends[0]) || !inside(ends[1])) return []
      const one = boxOf.get(ends[0])
      const two = boxOf.get(ends[1])
      const size = sizeIn(ends[0])
      if (one === undefined || two === undefined || size === undefined) return []
      const down = Math.max(one.y, two.y) - Math.min(one.y + one.h, two.y + two.h)
      return down > 0 && overlap(one.x, one.x + one.w, two.x, two.x + two.w) ? [down / size] : []
    })
  },
  "component-view-zone-inset": containerView["container-view-zone-inset"],
}
