import { defineOperation, targeted } from "../operation.js"

export const move = defineOperation({
  name: "move",
  fields: ["target", "targets", "parent", "after", "before", "group", "box"],
  writes: true,
  example: "move({ target: get({ target: slide }).children[0], box: { x: 160, y: 200 } })",
  run: async (at, fields) => {
    await at.edit({ ...targeted(fields), op: "move" })
  },
})
