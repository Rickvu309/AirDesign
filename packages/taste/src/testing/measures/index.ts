import type { Need } from "../../families/kit/needs.js"
import type { Layer } from "../layers.js"
import { compare } from "./by-need/compare.js"
import { explain } from "./by-need/explain.js"
import { plan } from "./by-need/plan.js"
import { prove } from "./by-need/prove.js"
import { show } from "./by-need/show.js"
import { state } from "./by-need/state.js"
import { partMeasures } from "./parts.js"

export type MeasureOf = (
  layers: readonly Layer[],
  slide: { readonly w: number; readonly h: number },
) => readonly number[]

type Measures = Readonly<Record<string, Readonly<Record<string, MeasureOf>>>>

export const measuresByNeed = { prove, explain, compare, plan, show, state } satisfies Record<Need, Measures>

export const measures: Measures = Object.assign({}, ...Object.values(measuresByNeed), partMeasures)
