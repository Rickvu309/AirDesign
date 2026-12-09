import { expect, it } from "vitest"

import { olderDrawing } from "./older-drawing.js"

const dot = "\u00b7"
const dash = "\u2014"
const enDash = "\u2013"

it.each([
  [`West hub ${dot} 81`, "West hub: 81"],
  [`West hub ${dash} 81`, "West hub: 81"],
  [`20 min ${dot} Ana ${dot} Information`, "20\u00a0min, Ana, Information"],
  [`USD 180,000 ${dot} 15%`, "USD 180,000 (15%)"],
  [
    `M1 = first month after first payment ${dot} Blank = future`,
    "M1 = first month after first payment; blank = future",
  ],
  [`58% ${dot} Supplier audits across all regions`, "58% of supplier audits across all regions"],
  [`Met ${dot} 0 min`, "Met"],
  [dash, "n/a"],
  [`74% ${dot} First 3`, "74.4% from the first 3"],
  [`Northern Ireland ${dot} ${enDash}`, "Northern Ireland: n/a"],
])("takes %j for an older drawing of %j", (saved, drawn) => {
  expect(olderDrawing(saved, drawn)).toBe(true)
})

it.each([
  [`East hub ${dot} 81`, "West hub: 81"],
  [`West hub ${dot} 80`, "West hub: 81"],
  [`West hub ${dot} 81 est.`, "West hub: 81"],
  ["West hub / 81", "West hub: 81"],
  ["West hub, 81", "West hub: 81"],
  [`Met ${dot} 5 min`, "Met"],
  [`Shortfall ${dot} 14 min`, "Shortfall of 15 min"],
  [`WEST HUB ${dot} 81`, "West hub: 81"],
  [`West HUB ${dot} 81`, "West hub: 81"],
  [`From start ${dot} Working days (Mon${enDash}Fri)`, `Working days from start (Mon${enDash}Fri)`],
  ["CONSUMER\nREDSHIFT\nMarketing analytics", "CONSUMER, REDSHIFT\nMarketing analytics"],
  ["West\nhub: 81", "West hub: 81"],
  [`74% ${dot} First 3`, "75.4% from the first 3"],
  [`West hub ${dot} 81 ${dot} 2025`, "West hub: 81"],
])("takes %j for a person's edit of %j", (saved, drawn) => {
  expect(olderDrawing(saved, drawn)).toBe(false)
})
