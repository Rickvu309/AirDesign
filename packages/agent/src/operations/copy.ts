import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"

import { readPaste } from "../kit-paste.js"
import { defineOperation, roots, targeted } from "../operation.js"

export const copy = defineOperation({
  name: "copy",
  fields: ["target", "targets", "from", "parent", "box"],
  writes: true,
  example: "copy({ targets: get({ target: slide }).children })",
  run: async (at, fields) => {
    const { theme, size, values } = doom.deckOf(at.view)
    const paste = readPaste(fields, variablesOf(theme, size, values))
    if (paste === undefined) return roots(at, await at.edit({ ...targeted(fields), op: "copy" }))
    if ("fields" in paste) return at.refuse(paste)
    const parent = at.node(fields.parent, "parent")
    return roots(at, await at.step({ op: "paste", parent: parent.id, ...paste }))
  },
})
