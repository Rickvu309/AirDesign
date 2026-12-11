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
  ["39 min", "Current 39 min"],
  ["45\u00a0min", "Target 45 min"],
])("takes %j for an older drawing of %j", (saved, drawn) => {
  expect(olderDrawing(saved, drawn)).toBe(true)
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
  ["38 min", "Current 39 min"],
  ["39 min", "Current Harbor 39 min"],
  ["39 min", "current 39 min"],
  ["Harbor", "Current Harbor"],
])("takes %j for a person's edit of %j", (saved, drawn) => {
  expect(olderDrawing(saved, drawn)).toBe(false)
})
