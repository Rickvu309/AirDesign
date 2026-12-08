import { same } from "../../scripts/same.mjs"
import { gatePlan, gateUnitLimit } from "./gate.mjs"

const many = Array.from({ length: gateUnitLimit + 1 }, (_, at) => `block/b${String(at)}`)

same(
  "the gate draws a bounded reach, with the units whose gold changed",
  gatePlan(
    ["block/agenda"],
    ["packages/taste/src/blocks/plan/agenda/block.ts", "packages/taste/gold/part/axis.gold.json"],
  ),
  { units: ["block/agenda", "part/axis"] },
)
same(
  "the gate leaves a reach of every unit to ci and names the command",
  gatePlan(undefined, ["packages/doom/src/index.ts"]),
  {
    skip: "the change can reach every unit, so the drawing check for this change runs in ci; run it here with pnpm skiair:changed",
  },
)
same(
  "the gate leaves a reach over its limit to ci",
  gatePlan(many, []).skip,
  `the change reaches ${String(gateUnitLimit + 1)} units, over the gate's ${String(gateUnitLimit)}, so the drawing check for this change runs in ci; run it here with pnpm skiair:changed`,
)
same("a change that reaches nothing draws nothing", gatePlan([], ["apps/web/src/editing/agent-arrivals.ts"]), {
  units: [],
})
console.log("skiair gate tests passed")
