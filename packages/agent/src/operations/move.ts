import * as doom from "@airdesign/doom"

import { refused } from "../answer.js"
import { defineOperation, targeted } from "../operation.js"

export const move = defineOperation({
  name: "move",
  fields: ["target", "targets", "parent", "after", "before", "above", "under", "group", "box"],
  writes: true,
  example: "move({ target: get({ target: slide }).children[0], box: { x: 160, y: 200 } })",
  run: async (at, { above, under, ...fields }) => {
    const places = Object.entries({ above, under, after: fields.after, before: fields.before })
    const given = places.flatMap(([name, value]) => (value === undefined ? [] : [name]))
    for (const [field, value] of places.slice(0, 2))
      if (value === null) at.refuse(refused("field", { field, note: `Give the layer that this one goes ${field}.` }))
    const near = above ?? under
    if (near !== undefined && given.length > 1)
      at.refuse(refused("field", { field: given[0]!, note: `Give ${given.join(" or ")}, not both.` }))
    const beside = {
      ...(above === undefined ? {} : { after: above }),
      ...(under === undefined ? {} : { before: under }),
    }
    const field = above === undefined ? "under" : "above"
    const beneath = near === undefined ? undefined : at.node(near, field)
    if (beneath?.type === "slide")
      at.refuse(
        refused("field", { field, note: `${beneath.id} is not a layer. To put it in order, give after or before.` }),
      )
    const holder = beneath && doom.parentOf(beneath)?.id
    if (holder !== undefined && fields.parent !== undefined && at.node(fields.parent, "parent").id !== holder)
      at.refuse(
        refused("field", {
          field: "parent",
          note: `${beneath!.id} lies in ${holder}. Leave parent out, or give that one.`,
        }),
      )
    const parent = fields.parent !== undefined || holder === undefined ? {} : { parent: holder }
    await at.edit({ ...targeted(fields), ...beside, ...parent, op: "move" })
  },
})
