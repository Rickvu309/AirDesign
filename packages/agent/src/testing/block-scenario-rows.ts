import { breakeven } from "./breakeven-scenario.js"
import { costCurve } from "./cost-curve-scenario.js"
import { gridRows } from "./grid-blocks-scenarios.js"
import { iceberg } from "./iceberg-scenario.js"
import { marketSizing } from "./market-sizing-scenarios.js"
import { operatingRhythm } from "./operating-rhythm-scenario.js"
import { segmentProfiles } from "./segment-profiles-scenarios.js"
import { diagramRow } from "./suite-architecture.js"

export const blockRows = [
  ...gridRows,
  ...[segmentProfiles, operatingRhythm, costCurve, iceberg, breakeven, marketSizing].map(diagramRow),
]
