import { isText, type Layer } from "../../../../testing/layers.js"
import { median } from "../../../../testing/measures/marks.js"

const observedRates = (layers: readonly Layer[]) => layers.filter(({ name }) => name.startsWith("Rate: "))

export const cohortTable = {
  "cohort-table-geometry": (layers: readonly Layer[]) => {
    const observed = observedRates(layers)
    return observed.length === 0
      ? []
      : [(median(observed.map(({ box }) => box.h)) / median(observed.map(({ box }) => box.w))) * 100]
  },
  "cohort-table-printed-rates": (layers: readonly Layer[]) => {
    const observed = observedRates(layers)
    return observed.length === 0
      ? []
      : [(observed.filter(isText).filter(({ chars }) => chars.endsWith("%")).length / observed.length) * 100]
  },
}
