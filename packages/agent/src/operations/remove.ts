import { defineOperation, targeted } from "../operation.js"

export const remove = defineOperation({
  name: "remove",
  fields: ["target", "targets"],
  writes: true,
  example: "remove({ target: get({ target: slide }).children[0] })",
  run: async (at, fields) => {
    await at.edit({ ...targeted(fields), op: "remove" })
  },
})
