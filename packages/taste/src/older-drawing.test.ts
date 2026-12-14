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
  ["39\u00a0min", "Current 39\u00a0min", "Current value: Harbor"],
  ["45\u00a0min", "Target 45\u00a0min", "Target value: North"],
  ["x", "Current x", "Current value: East"],
])("takes %j for a gap value drawn before it named its series, as %j in %j", (saved, drawn, layer) => {
  expect(olderDrawing(saved, drawn, layer)).toBe(true)
})

it.each([`Low point ${dot} File list is unclear`, "Low point: File list is unclear"])(
  "takes the journey map's %j for a low-point reason drawn before the tag moved onto the curve",
  (saved) => {
    expect(olderDrawing(saved, "File list is unclear", "Evidence: Get files")).toBe(true)
  },
)

it.each([
  ["Low point: File list is unclear", "File list is unclear", "Theme: Get files"],
  ["Low point: File list is long", "File list is unclear", "Evidence: Get files"],
  ["Our low point: File list is unclear", "File list is unclear", "Evidence: Get files"],
])("keeps %j as a person's edit of %j in %j", (saved, drawn, layer) => {
  expect(olderDrawing(saved, drawn, layer)).toBe(false)
})

it.each([
  ["38\u00a0min", "Current 39\u00a0min", "Current value: Harbor"],
  ["39\u00a0min", "Current Harbor 39\u00a0min", "Current value: Harbor"],
  ["39\u00a0min", "current 39\u00a0min", "Current value: Harbor"],
  ["39\u00a0min", "Target 39\u00a0min", "Current value: Harbor"],
  ["39 min", "Current 39\u00a0min", "Current value: Harbor"],
  ["39\u00a0min ", "Current 39\u00a0min", "Current value: Harbor"],
  ["39\u00a0min", "Current 39\u00a0min", undefined],
  ["50.9%", "Target 50.9%", "Comparison"],
  ["2027", "Target 2027", "Name"],
  ["traffic peaked in July 1960", "Airline traffic peaked in July 1960", "Title"],
])("keeps %j as a person's edit of %j in %j", (saved, drawn, layer) => {
  expect(olderDrawing(saved, drawn, layer)).toBe(false)
})

it.each([
  ["n/a", ""],
  [dash, ""],
  ["Owner to be agreed", ""],
  ["Not yet researched", ""],
  ["Tampering\nPrices edited in the form\nMitigation to be defined", "Tampering\nPrices edited in the form"],
  ["Billing\nSends the invoices\nOwner to be agreed", "Billing\nSends the invoices"],
  ["To be confirmed, Lea, To be confirmed", "Lea"],
  ["Now, To be confirmed", "Now"],
  ["Increase active customers\nMeasure to be set", "Increase active customers"],
  ["End to be confirmed", "Estimated end"],
  [
    `Repudiation ${dot} Edits leave no audit trail\nMitigation to be defined`,
    "Repudiation: Edits leave no audit trail",
  ],
])("takes the retired stand-in in %j for an older drawing of %j", (saved, drawn) => {
  expect(olderDrawing(saved, drawn)).toBe(true)
})

it.each([
  ["Owner to be agreed", "Jonas"],
  ["Owner to be agreed with the board", ""],
  ["Lea, To be confirmed", "Ana"],
  ["Tampering\nPrices edited\nMitigation to be defined", "Tampering\nPrices changed"],
  ["Jonas", ""],
  ["Sales, TBD", "Sales"],
  ["Lea, n/a", "Lea"],
  ["Dependencies\nNone", "Dependencies"],
  ["Risks\nUnknown", "Risks"],
])("keeps %j as typed words beside a drawing of %j", (saved, drawn) => {
  expect(olderDrawing(saved, drawn)).toBe(false)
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

it.each([
  ["Decline\n[can retry] / Request card", "Decline\nif can retry / Request card"],
  ["Authorize [issuer approves]", "Authorize\nif issuer approves"],
  ["Capture [hold valid]", "Capture if hold valid"],
])("takes the bracketed guard %j for an older drawing of %j on a transition", (saved, drawn) => {
  expect(olderDrawing(saved, drawn, "Transition label: a → b")).toBe(true)
})

it.each([
  ["Capture [hold valid]", "Capture if hold void", "Transition label: a → b"],
  ["Capture [hold valid]", "Capture if hold valid", "Card: a"],
])("keeps %j as typed words beside %j in %j", (saved, drawn, layer) => {
  expect(olderDrawing(saved, drawn, layer)).toBe(false)
})
