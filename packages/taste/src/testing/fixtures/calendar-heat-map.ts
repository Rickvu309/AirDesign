import type { Fixture } from "../fixture.js"
import { pairedCalendarSample } from "../../blocks/calendar-heat-map.js"

export const calendarHeatMap = {
  sample: {
    ...pairedCalendarSample,
    source: "AirDesign simulation: Riverside bike rental counts, 2024–2025",
  },
  parts: ["header", "heat-cell", "label", "colour-scale", "source-line"],
} satisfies Fixture
