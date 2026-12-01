import type { Need } from "@airdesign/taste"
import { compare } from "./block-changes/compare.js"
import { explain } from "./block-changes/explain.js"
import { plan } from "./block-changes/plan.js"
import { prove } from "./block-changes/prove.js"
import { show } from "./block-changes/show.js"
import { state } from "./block-changes/state.js"

export const blockChangesByNeed = { prove, explain, compare, plan, show, state } satisfies Record<Need, unknown>

export const blockChanges: Readonly<Record<string, Readonly<Record<string, unknown>>>> = Object.assign(
  {},
  ...Object.values(blockChangesByNeed),
)
