import * as doom from "@airdesign/doom"

import { looksOf, type Scenario } from "./suite-architecture.js"

const insert = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "breakeven", parent: "${slide}", ...${JSON.stringify(props)} })`

const named = (end: doom.Doom, name: string) => looksOf(end).some(({ node }) => doom.propOf(node, "name") === name)

const model = {
  title: "The Lisbon clinic breaks even at 6,000 visits a year",
  subtitle: "Annual revenue and cost against patient visits, new Lisbon clinic, first full year",
  across: "Patient visits a year, thousand",
  up: "€ thousand a year",
  fixedCost: 720,
  unitCost: 30,
  capacity: 10,
  plan: 8,
  prefix: "€",
  suffix: "k",
  volumeSuffix: "k visits",
}

export const breakeven: Scenario = {
  id: "breakeven-lisbon-clinic",
  prompt:
    "Show where our new Lisbon clinic breaks even. Fixed costs are €720k a year, each visit costs €30 in supplies and staff time and brings in €150. The clinic can take 10,000 visits a year and we plan for 8,000.",
  theme: "consulting",
  script: (slide) => insert(slide, { ...model, unitPrice: 150 }),
  landed: (end) => ["Break-even", "Loss", "Profit", "Plan", "Profit at plan"].every((name) => named(end, name)),
  wrong: (slide) => insert(slide, { ...model, unitPrice: 25 }),
  reason: "tool",
}
