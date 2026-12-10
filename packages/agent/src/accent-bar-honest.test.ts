import { describe, expect, it } from "vitest"

import { barsOn, E, F, filled, L, R, T, title, two } from "./testing/bar-cases.js"

const honest: Record<string, readonly string[]> = {
  "a grey y-axis with a two-line axis title right of it": [
    F("Plot", "s", 160, 300, 1000, 400),
    R("Plot", "Y axis", 0, 0, 2, 400, `"text2"`),
    T("Plot", "Axis title", "Revenue, $m\\nfrom 2020 to 2026", 16, 0, 400, 80),
    R("Plot", "Bar 1", 120, 200, 80, 200),
    R("Plot", "Bar 2", 240, 100, 80, 300),
  ],
  "a target line in a bar chart": [
    F("Plot", "s", 160, 300, 1000, 400),
    R("Plot", "Bar 1", 100, 200, 80, 200),
    R("Plot", "Bar 2", 600, 100, 80, 300),
    R("Plot", "Target line", 400, 0, 2, 400, `"accent2"`),
    T("Plot", "Target", "Target", 408, 0, 160, 30),
  ],
  "bar chart rows in their own frames, bar above label": [0, 1, 2].flatMap((i) => [
    F(`Row${i}`, "s", 160, 300 + i * 90, 1000, 80),
    R(`Row${i}`, "Bar", 0, 0, 100 + i * 150, 10),
    T(`Row${i}`, "Label", `Region ${i + 1}, ${10 + i * 15}% of revenue`, 0, 20, 700, 40),
  ]),
  "bar chart rows in their own frames, bar above a big value": [0, 1, 2].flatMap((i) => [
    F(`Row${i}`, "s", 160, 300 + i * 120, 1000, 110),
    R(`Row${i}`, "Bar", 0, 0, 60 + i * 30, 10),
    T(`Row${i}`, "Value", `$${12 + i}m`, 0, 20, 700, 80, `, textStyle: "heading"`),
  ]),
  "bar chart rows, label left and bar right": [0, 1, 2].flatMap((i) => [
    F(`Row${i}`, "s", 160, 300 + i * 60, 1200, 40),
    T(`Row${i}`, "Label", `Region ${i + 1}`, 0, 0, 200, 40),
    R(`Row${i}`, "Bar", 220, 14, 100 + i * 150, 12),
  ]),
  "a score bar in a card with its label under it": [
    F("Score", "s", 160, 300, 500, 200, filled),
    R("Score", "Bar", 24, 24, 180, 8),
    T("Score", "Words", "Customer score 3.6 of 5", 24, 44, 400, 40),
  ],
  "a footer rule above footer text": [
    R("s", "Footer rule", 160, 1000, 1600, 2),
    T("s", "Footer", "Source: company filings 2026", 160, 1010, 600, 30),
  ],
  "a short rule above a body-size figure in a card grid": [0, 1, 2].flatMap((i) => [
    F(`Kpi${i}`, "s", 160 + i * 540, 300, 500, 240, filled),
    R(`Kpi${i}`, "Dash", 24, 24, 40, 4),
    T(`Kpi${i}`, "Figure", "$12m", 24, 40, 300, 80),
  ]),
  "a bracket under a span of columns": [
    T("s", "Col A", "2024", 160, 300, 200, 40),
    T("s", "Col B", "2025", 400, 300, 200, 40),
    R("s", "Span", 160, 350, 440, 3, `"text2"`),
    T("s", "Span label", "Two-year plan", 160, 360, 440, 40),
  ],
  "an accent rule under a table header": [
    F("Table", "s", 160, 300, 1200, 300),
    T("Table", "H1", "Region", 0, 0, 400, 40),
    T("Table", "H2", "Revenue", 600, 0, 400, 40),
    R("Table", "Header rule", 0, 44, 1200, 3),
    T("Table", "R1", "North", 0, 56, 400, 40),
    T("Table", "R2", "$12m", 600, 56, 400, 40),
  ],
  "a heavy accent rule under heading-size table headers": [
    F("Table", "s", 160, 300, 1200, 300),
    T("Table", "H1", "Region", 0, 0, 400, 50, `, textStyle: "heading"`),
    T("Table", "H2", "Revenue", 600, 0, 400, 50, `, textStyle: "heading"`),
    R("Table", "Header rule", 0, 54, 1200, 6),
    T("Table", "R1", "North", 0, 70, 400, 40),
  ],
  "a timeline spine with dots": [
    F("Timeline", "s", 160, 300, 1600, 200),
    R("Timeline", "Spine", 0, 40, 1600, 4),
    ...[0, 1, 2].flatMap((i) => [
      E("Timeline", `Dot ${i}`, i * 600, 32, 20),
      T("Timeline", `Label ${i}`, `Q${i + 1} launch`, i * 600, 64, 300, 40),
    ]),
  ],
  "a timeline spine with labels under it": [
    F("Timeline", "s", 160, 300, 1600, 200),
    R("Timeline", "Spine", 0, 0, 1600, 4),
    ...[0, 1, 2].map((i) => T("Timeline", `Label ${i}`, `Q${i + 1} launch`, i * 600, 16, 300, 40)),
  ],
  "a vertical timeline spine beside two-line entries": [
    F("Timeline", "s", 160, 200, 800, 700),
    R("Timeline", "Spine", 0, 0, 4, 600),
    ...[0, 1, 2].map((i) => T("Timeline", `Entry ${i}`, `Q${i + 1} launch\\nTwo teams ship`, 24, i * 200, 600, 80)),
  ],
  "an accent divider between two columns": [
    T("s", "Left", two, 160, 300, 700, 200),
    R("s", "Divider", 900, 300, 2, 200),
    T("s", "Right", two, 940, 300, 700, 200),
  ],
  "a divider between two columns inside a card": [
    F("Card", "s", 160, 300, 1200, 400, filled),
    T("Card", "Left", two, 24, 24, 540, 300),
    R("Card", "Divider", 600, 24, 2, 300),
    T("Card", "Right", two, 624, 24, 540, 300),
  ],
  "a progress bar with its track and a label under it": [
    F("Progress", "s", 160, 300, 800, 100),
    R("Progress", "Track", 0, 0, 800, 8, `"background2"`),
    R("Progress", "Fill", 0, 0, 560, 8),
    T("Progress", "Label", "70% of plan reached by June", 0, 20, 800, 40),
  ],
  "a progress fill with a caption under it": [
    F("Progress", "s", 160, 300, 800, 100),
    R("Progress", "Fill", 0, 0, 300, 8),
    T("Progress", "Label", "38% of the budget used", 0, 20, 800, 40),
  ],
  "a progress fill in a KPI card": [
    F("Kpi", "s", 160, 300, 600, 200, filled),
    T("Kpi", "Figure", "72%", 24, 24, 300, 80),
    R("Kpi", "Fill", 24, 120, 200, 8),
    T("Kpi", "Caption", "of seats sold by launch week", 24, 140, 500, 40),
  ],
  "a progress fill along part of a card's top": [
    F("Card", "s", 160, 300, 600, 200, filled),
    R("Card", "Fill", 0, 0, 360, 8),
    T("Card", "Caption", "60% of seats sold", 24, 32, 500, 40),
  ],
  "a deck progress strip across part of the slide's top": [R("s", "Progress", 0, 0, 768, 6), title(40)],
  "a linear gauge with its value above": [
    F("Gauge", "s", 160, 300, 600, 200),
    T("Gauge", "Value", "72%", 0, 0, 300, 100, `, textStyle: "bigNumber"`),
    R("Gauge", "Track", 0, 120, 600, 12, `"background2"`),
    R("Gauge", "Fill", 0, 120, 420, 12),
  ],
  "a bullet chart": [
    F("Bullet", "s", 160, 300, 1000, 60),
    T("Bullet", "Label", "Revenue vs plan", 0, 0, 240, 40),
    R("Bullet", "Track", 260, 8, 600, 24, `"background2"`),
    R("Bullet", "Measure", 260, 16, 400, 8),
    R("Bullet", "Target", 760, 4, 3, 32, `"text"`),
  ],
  "a Gantt chart": [
    F("Gantt", "s", 160, 300, 1400, 300),
    ...[0, 1, 2].flatMap((i) => [
      T("Gantt", `Task ${i}`, `Workstream ${i + 1}`, 0, i * 60, 200, 40),
      R("Gantt", `Bar ${i}`, 240 + i * 100, i * 60 + 14, 200 + i * 80, 12),
    ]),
  ],
  "a Gantt bar with a caption under it": [
    F("Gantt", "s", 160, 300, 1200, 200),
    T("Gantt", "Task", "Build", 0, 0, 200, 40),
    R("Gantt", "Task bar", 240, 12, 300, 12),
    T("Gantt", "Note", "Six weeks, two teams, one release", 240, 32, 700, 40),
  ],
  "a rating row of five segments": [
    F("Rating", "s", 160, 300, 600, 100),
    ...[0, 1, 2, 3, 4].map((i) => R("Rating", `Segment ${i}`, i * 48, 0, 40, 8, i < 3 ? `"accent1"` : `"background2"`)),
    T("Rating", "Label", "3 of 5", 0, 20, 300, 40),
  ],
  "a slider with a knob": [
    F("Slider", "s", 160, 300, 600, 160),
    T("Slider", "Label", "Budget share", 0, 0, 400, 40),
    R("Slider", "Track", 0, 52, 600, 4, `"text2"`),
    E("Slider", "Knob", 380, 42, 24),
    T("Slider", "Value", "38%", 0, 72, 300, 60, `, textStyle: "heading"`),
  ],
  "an underlined link with a rule under it": [
    T("s", "Link", "Read the full report", 160, 300, 600, 40, `, underline: true, color: "accent1"`),
    R("s", "Link rule", 160, 344, 400, 2),
  ],
  "an axis with gridlines": [
    F("Plot", "s", 160, 300, 1000, 400),
    ...[0, 1, 2, 3].map((i) => R("Plot", `Grid ${i}`, 60, i * 100, 940, 1, `"text2"`)),
    R("Plot", "Y axis", 58, 0, 2, 400),
    T("Plot", "Y label", "100", 0, 0, 50, 30),
    R("Plot", "Bar", 120, 200, 80, 200),
  ],
  "an accent y-axis with a two-line series label": [
    F("Plot", "s", 160, 300, 1000, 400),
    R("Plot", "Y axis", 0, 0, 2, 400),
    T("Plot", "Series label", "Revenue, $m\\nfrom 2020 to 2026", 16, 0, 400, 80),
    R("Plot", "Bar", 120, 200, 80, 200, `"accent2"`),
  ],
  "a bracket right of two items": [
    T("s", "Item A", "Build", 160, 300, 300, 40),
    T("s", "Item B", "Buy", 160, 360, 300, 40),
    R("s", "Bracket", 480, 300, 3, 100),
    T("s", "Label", "Two ways\\nto get there", 500, 330, 300, 80),
  ],
  "a bracket left of two items": [
    R("s", "Bracket", 160, 300, 3, 100, `"text2"`),
    T("s", "Items", "Build in house\\nBuy a vendor", 180, 300, 400, 100),
  ],
  "a legend line key beside a two-line label": [
    F("Legend", "s", 160, 300, 600, 120),
    R("Legend", "Key", 0, 18, 32, 3),
    T("Legend", "Label", "England average\\nall regions", 44, 0, 400, 80),
  ],
  "stacked legend keys": [
    F("Legend", "s", 160, 300, 600, 160),
    R("Legend", "Key 1", 0, 18, 32, 3),
    T("Legend", "Label 1", "England\\naverage", 44, 0, 400, 70),
    R("Legend", "Key 2", 0, 98, 32, 3, `"accent2"`),
    T("Legend", "Label 2", "London\\naverage", 44, 80, 400, 70),
  ],
  "a legend swatch beside a two-line label": [
    F("Legend", "s", 160, 300, 600, 120),
    R("Legend", "Swatch", 0, 12, 16, 16),
    T("Legend", "Label", "Forecast\\nrange", 28, 0, 300, 80),
  ],
  "a vertical legend key beside a two-line label": [
    F("Legend", "s", 160, 300, 600, 120),
    R("Legend", "Key", 0, 0, 4, 80, `"accent2"`),
    T("Legend", "Label", "Forecast\\nrange", 16, 0, 300, 80),
  ],
  "a reference line with its label at the top": [
    F("Plot", "s", 160, 300, 1000, 400),
    R("Plot", "Target line", 400, 0, 2, 400, `"accent2"`),
    T("Plot", "Target", "Target", 408, 0, 160, 30),
  ],
  "an active tab underline": [
    T("s", "Tab", "Overview", 160, 300, 200, 40),
    R("s", "Tab line", 160, 344, 200, 3),
    T("s", "Tab 2", "Detail", 400, 300, 200, 40),
  ],
  "an ink rule over a section label": [
    R("s", "Section rule", 160, 300, 1600, 3),
    T("s", "Section", "Delivery", 160, 316, 400, 40),
  ],
  "two stacked bar segments": [
    R("s", "Seg A", 160, 300, 600, 10),
    R("s", "Seg B", 760, 300, 300, 10, `"accent2"`),
    T("s", "Caption", "Revenue split by region", 160, 320, 900, 40),
  ],
  "a status bar left of a two-line row": [
    F("Row", "s", 160, 300, 1200, 80),
    R("Row", "Status", 0, 0, 6, 80, `"accent2"`),
    T("Row", "Words", "Project Atlas\\nOn track, ships in May", 20, 0, 800, 80),
  ],
  "a highlight bar under a number": [T("s", "Number", "$12m", 160, 300, 300, 120), R("s", "Under", 160, 424, 300, 6)],
  "a stat with a trend line under it": [
    T("s", "Figure", "$12m", 160, 300, 300, 100, `, textStyle: "bigNumber"`),
    L("s", "Trend", [160, 410], [460, 410], 3),
  ],
  "a stat with a long trend line above it": [
    L("s", "Trend", [160, 290], [460, 290], 2),
    T("s", "Figure", "$12m", 160, 300, 300, 100, `, textStyle: "bigNumber"`),
  ],
  "a thick header band behind the title": [
    R("s", "Band", 0, 0, 1920, 140),
    T("s", "Title", "Revenue grew 12%", 160, 30, 1600, 90, `, textStyle: "title", color: "background"`),
  ],
  "a full-width rule along the slide's foot": [R("s", "Foot", 0, 1072, 1920, 8), title()],
  "waterfall connectors between bars": [
    F("Plot", "s", 160, 300, 1000, 400),
    ...[0, 1, 2].flatMap((i) => [
      R("Plot", `Bar ${i}`, i * 200, 100 + i * 50, 80, 100),
      R("Plot", `Link ${i}`, i * 200 + 80, 100 + i * 50, 120, 2, `"text2"`),
    ]),
  ],
  "a highlight behind a title word": [title(), R("s", "Marker", 160, 140, 300, 16)],
  "a callout with a full accent outline": [
    F("Callout", "s", 160, 300, 900, 160, `, fill: "background2", stroke: "accent1", strokeWidth: 2`),
    T("Callout", "Words", two, 32, 24, 800, 110),
  ],
  "column headers with equal rules under them": [
    T("s", "Head A", "Today", 160, 300, 700, 50, `, textStyle: "heading"`),
    R("s", "Rule A", 160, 356, 700, 3),
    T("s", "Head B", "Tomorrow", 960, 300, 700, 50, `, textStyle: "heading"`),
    R("s", "Rule B", 960, 356, 700, 3),
    T("s", "Body A", two, 160, 372, 700, 110),
    T("s", "Body B", two, 960, 372, 700, 110),
  ],
}

describe("an agent is not told about a bar that is data or structure", () => {
  it.each(Object.entries(honest))("leaves %s alone", async (_, lines) => {
    expect(await barsOn(lines)).toEqual([])
  })
})
