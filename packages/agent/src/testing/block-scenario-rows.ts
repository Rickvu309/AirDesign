import { capabilityMapRow } from "./capability-map-scenarios.js"
import { dataMeshRow } from "./data-mesh-scenarios.js"
import { gridRows } from "./grid-blocks-scenarios.js"
import { landingZoneRow } from "./landing-zone-scenarios.js"
import { marketSizingRow } from "./market-sizing-scenarios.js"
import type { SuiteRow } from "./suite.js"

export const blockScenarioRows: readonly SuiteRow[] = [
  capabilityMapRow,
  landingZoneRow,
  dataMeshRow,
  ...gridRows,
  marketSizingRow,
]
