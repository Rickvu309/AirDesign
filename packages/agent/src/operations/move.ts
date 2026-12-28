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
    if (given.length > 1)
      at.refuse(refused("field", { field: given[0]!, note: `Give ${given.join(" or ")}, not both.` }))
    const beside = {
      ...(above === undefined ? {} : { after: above }),
      ...(under === undefined ? {} : { before: under }),
    }
    await at.edit({ ...targeted(fields), ...beside, op: "move" })
  },
})
