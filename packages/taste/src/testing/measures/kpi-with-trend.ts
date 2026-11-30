import { isText, type Layer } from "../layers.js"

export const kpiWithTrend = {
  "kpit-number-size": (layers: readonly Layer[]) =>
    layers
      .filter(isText)
      .filter(({ name }) => name.startsWith("Number"))
      .map(({ fontSize }) => fontSize),
}
