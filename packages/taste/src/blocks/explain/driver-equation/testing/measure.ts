import type { Layer } from "../../../../testing/layers.js"

const row = (layers: readonly Layer[]) => {
  const root = layers.find(({ name }) => name === "Driver equation")
  return layers.filter(({ parent }) => parent === root?.id).toSorted((a, b) => a.box.x - b.box.x)
}
const isTerm = ({ name }: Layer) => name.startsWith("Driver: ")
const isOperator = ({ name }: Layer) => /^(Times|Plus|Minus|Over): /.test(name) || name === "Equals"

export const driverEquation = {
  "term-count": (layers: readonly Layer[]) => [row(layers).filter(isTerm).length],
  "operator-term-width-share": (layers: readonly Layer[]) => {
    const found = row(layers)
    const at = found.findIndex((each) => isOperator(each) && each.name !== "Equals")
    const [before, operator, after] = [found[at - 1], found[at], found[at + 1]]
    if (operator === undefined || before === undefined || after === undefined) return []
    return [operator.box.w / Math.min(before.box.w, after.box.w)]
  },
  "term-width-evenness": (layers: readonly Layer[]) => {
    const widths = row(layers)
      .filter(isTerm)
      .map(({ box }) => box.w)
    return widths.length === 0 ? [] : [Math.min(...widths) / Math.max(...widths)]
  },
  "operator-centring-offset": (layers: readonly Layer[]) => {
    const found = row(layers)
    const offsets = found.flatMap((operator, at) => {
      const [before, after] = [found[at - 1], found[at + 1]]
      if (!isOperator(operator) || before === undefined || after === undefined) return []
      const middle = (before.box.x + before.box.w + after.box.x) / 2
      return [Math.abs(operator.box.x + operator.box.w / 2 - middle) / operator.box.w]
    })
    return offsets.length === 0 ? [] : [Math.max(...offsets)]
  },
}
