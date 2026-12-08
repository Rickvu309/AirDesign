import * as doom from "@airdesign/doom"

import { defineOperation, roots, targeted } from "../operation.js"

const looks: readonly string[] = doom.lookNames

export const group = defineOperation({
  name: "group",
  fields: ["target", "targets", ...looks],
  writes: true,
  example: 'group({ targets: get({ target: slide }).children, layout: "column" })',
  run: async (at, fields) => {
    const made = roots(at, await at.edit({ ...targeted(fields), op: "group" }))
    at.named(fields.name, made)
    return made[0]
  },
})
