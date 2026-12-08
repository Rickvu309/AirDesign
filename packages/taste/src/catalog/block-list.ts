import { compare } from "./by-need/compare.js"
import { explain } from "./by-need/explain.js"
import { plan } from "./by-need/plan.js"
import { prove } from "./by-need/prove.js"
import { show } from "./by-need/show.js"
import { state } from "./by-need/state.js"
import type { Need } from "../families/kit/needs.js"

export const blocksByNeed = { prove, explain, compare, plan, show, state } satisfies Record<Need, readonly unknown[]>

export const definitions = Object.values(blocksByNeed).flat()
