import { isText, type Layer } from "../../../../testing/layers.js"

const percent = 100

export const useOfFunds = {
  "use-of-funds-pie-span": (layers: readonly Layer[]) => {
    const donut = layers.find(({ name }) => name === "Donut")
    const marks = layers.filter(isText).filter(({ name }) => name.startsWith("Name: "))
    if (donut === undefined || marks.length === 0) return []
    const left = Math.min(donut.box.x, ...marks.map(({ box }) => box.x))
    const right = Math.max(donut.box.x + donut.box.w, ...marks.map(({ right }) => right))
    return [(donut.box.w / (right - left)) * percent]
  },
}
