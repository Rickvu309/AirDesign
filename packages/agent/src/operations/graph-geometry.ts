import { told } from "../answer.js"
import { arrangeGraph, readGraph } from "../graph-geometry/index.js"
import { defineOperation } from "../operation.js"

export const graphGeometry = defineOperation({
  name: "graphGeometry",
  readsNoDeck: true,
  fields: ["box", "boxes", "groups", "lines", "path", "direction"],
  example:
    'graphGeometry({ box: { x: 80, y: 240, w: 1760, h: 720 }, boxes: [{ id: "app", w: 300, h: 160 }, { id: "api", w: 420, h: 320 }], lines: [{ from: "app", to: "api", label: { w: 150, h: 34 } }] })',
  run: (at, fields) => {
    const graph = readGraph(fields)
    const arranged = "note" in graph ? graph : arrangeGraph(graph)
    if ("note" in arranged) return at.refuse(told(false, { ok: false, refusal: "field", ...arranged }))
    return arranged
  },
})
