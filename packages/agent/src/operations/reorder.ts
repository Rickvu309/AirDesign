import { defineOperation, targeted } from "../operation.js"

export const reorder = defineOperation({
  name: "reorder",
  fields: ["target", "targets", "direction"],
  writes: true,
  example:
    'const card = insert({ parent: slide, kind: "shape", shape: "rect", fill: "accent1" })\nreorder({ target: card, direction: "back" })',
  run: async (at, fields) => {
    await at.edit({ ...targeted(fields), op: "reorder" })
  },
})
