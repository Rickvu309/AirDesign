import type { Layer } from "../../../../testing/layers.js"

const percent = 100

const outerAndInner = (layers: readonly Layer[]) => {
  const filled = layers.find(({ name }) => name === "Fill")
  const [outer, inner] = [...(filled?.path ?? "").matchAll(/A([0-9.]+) /g)].map(([, rx]) => Number(rx))
  return outer === undefined || inner === undefined ? undefined : { outer, inner }
}

export const gauge = {
  "gauge-arc-thickness": (layers: readonly Layer[]) => {
    const ring = outerAndInner(layers)
    return ring === undefined ? [] : [((ring.outer - ring.inner) / ring.outer) * percent]
  },
  "gauge-value-size": (layers: readonly Layer[]) => {
    const ring = outerAndInner(layers)
    const value = layers.find(({ name }) => name === "Value")?.fontSize
    return ring === undefined || value === undefined ? [] : [(value / ring.outer) * percent]
  },
}
