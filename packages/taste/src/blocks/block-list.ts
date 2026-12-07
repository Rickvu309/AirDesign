import { compare } from "./by-need/compare.js"
import { explain } from "./by-need/explain.js"
import { plan } from "./by-need/plan.js"
import { prove } from "./by-need/prove.js"
import { show } from "./by-need/show.js"
import { state } from "./by-need/state.js"
import type { Need } from "./needs.js"

type ByNeed = {
  readonly prove: typeof prove
  readonly explain: typeof explain
  readonly compare: typeof compare
  readonly plan: typeof plan
  readonly show: typeof show
  readonly state: typeof state
}

type Definition = ByNeed[Need][number]

export const blocksByNeed: ByNeed = { prove, explain, compare, plan, show, state }

export const definitions: readonly Definition[] = Object.values(blocksByNeed).flat()
