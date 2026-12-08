import * as doom from "@airdesign/doom"

import { defineOperation, roots } from "../operation.js"

const looks: readonly string[] = doom.lookNames

export const replace = defineOperation({
  name: "replace",
  fields: ["target", "kind", ...looks],
  writes: true,
  example: 'replace({ target: get({ target: slide }).children[0], kind: "text", text: "Revenue grew 12%" })',
  run: async (at, fields) => {
    const made = roots(at, await at.edit({ ...fields, op: "replace" }))
    at.named(fields.name, made)
    return made[0]
  },
})
