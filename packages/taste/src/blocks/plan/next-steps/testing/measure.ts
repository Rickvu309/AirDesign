import { isText, type Layer } from "../../../../testing/layers.js"

const steps = /^Step: /

export const nextSteps = {
  "next-steps-count": (layers: readonly Layer[]) => [layers.filter(({ name }) => steps.test(name)).length],
  "next-steps-size": (layers: readonly Layer[]) =>
    layers
      .filter(isText)
      .filter(({ name }) => name === "Action")
      .map(({ fontSize }) => fontSize),
}
