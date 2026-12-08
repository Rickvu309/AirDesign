import type { Layer } from "../../../../testing/layers.js"

export const maturityAssessment = {
  "maturity-assessment-exhibit-proportion": (layers: readonly Layer[]) => {
    const exhibit = layers.find(({ name }) => name === "Assessment")
    return exhibit === undefined ? [] : [exhibit.box.w / exhibit.box.h]
  },
  "maturity-assessment-name-share": (layers: readonly Layer[]) => {
    const exhibit = layers.find(({ name }) => name === "Assessment")
    const name = layers.find(({ name }) => name.startsWith("Capability: "))
    return exhibit === undefined || name === undefined ? [] : [name.box.w / exhibit.box.w]
  },
}
