import type { Layer } from "../../../../testing/layers.js"

const bays = ["Operating model", "Financial model"]

export const businessModelCanvas = {
  "business-model-canvas-cells": (layers: readonly Layer[]) => {
    const ids = new Set(layers.filter(({ name }) => bays.includes(name)).map(({ id }) => id))
    return [layers.filter(({ parent }) => parent !== undefined && ids.has(parent)).length]
  },
  "business-model-canvas-strip-share": (layers: readonly Layer[]) => {
    const canvas = layers.find(({ name }) => name === "Canvas")
    const strip = layers.find(({ name }) => name === "Financial model")
    return canvas === undefined || strip === undefined ? [] : [(strip.box.h / canvas.box.h) * 100]
  },
}
