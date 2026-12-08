import { refused } from "../answer.js"
import { balancedBoxes } from "../balance-logos.js"
import { defineOperation } from "../operation.js"

export const balance = defineOperation({
  name: "balance",
  fields: ["targets"],
  writes: true,
  guide: "kit",
  example:
    'balance({ targets: ["stripe.com", "slack.com"].map((brand, at) => insert({ parent: slide, kind: "picture", fill: { image: `brand:${brand}` }, box: { x: 120 + at * 400, y: 600, w: 300, h: 100 } })) })',
  run: async (at, { targets }) => {
    const ids: readonly unknown[] = Array.isArray(targets) ? targets : targets === undefined ? [] : [targets]
    if (ids.length === 0) return at.refuse(refused("field", { field: "targets", fault: "missing" }))
    const nodes = ids.map((id) => at.node(id, "targets"))
    const made = balancedBoxes(at.view, nodes, await at.pictures(nodes))
    if ("note" in made) return at.refuse(refused("field", { field: "targets", ...made }))
    for (const { target, box } of made) await at.edit({ target, box, op: "update" })
  },
})
