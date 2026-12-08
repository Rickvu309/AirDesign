import { defineOperation } from "../operation.js"

export const ungroup = defineOperation({
  name: "ungroup",
  fields: ["target"],
  writes: true,
  example:
    'const frame = insert({ parent: slide, kind: "frame", layout: "column" })\ninsert({ parent: frame, kind: "text", text: "Kept" })\nungroup({ target: frame })',
  run: async (at, fields) => {
    await at.edit({ ...fields, op: "ungroup" })
  },
})
