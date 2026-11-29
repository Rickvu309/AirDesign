import type { Layer } from "../layers.js"
import { kpi } from "./kpi.js"

export type MeasureOf = (layers: readonly Layer[]) => readonly number[]

export const measures: Readonly<Record<string, Readonly<Record<string, MeasureOf>>>> = { kpi }
