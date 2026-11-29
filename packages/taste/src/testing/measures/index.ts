import type { Layer } from "../layers.js"
import { bar } from "./bar.js"
import { column } from "./column.js"
import { comparison } from "./comparison.js"
import { driverEquation } from "./driver-equation.js"
import { kpi } from "./kpi.js"
import { planTable } from "./plan-table.js"
import { processFlow } from "./process-flow.js"
import { shareBox } from "./share-box.js"
import { statement } from "./statement.js"
import { table } from "./table.js"
import { timeline } from "./timeline.js"
import { twoByTwo } from "./two-by-two.js"

export type MeasureOf = (
  layers: readonly Layer[],
  slide: { readonly w: number; readonly h: number },
) => readonly number[]

export const measures: Readonly<Record<string, Readonly<Record<string, MeasureOf>>>> = {
  bar,
  column,
  comparison,
  "driver-equation": driverEquation,
  kpi,
  "plan-table": planTable,
  "process-flow": processFlow,
  "share-box": shareBox,
  statement,
  table,
  timeline,
  "two-by-two": twoByTwo,
}
