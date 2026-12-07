import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const insert = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "market-sizing", parent: "${slide}", ...${JSON.stringify(props)} })`

const named = (end: doom.Doom, name: string) => looksOf(end).some(({ node }) => doom.propOf(node, "name") === name)

const tiers = [
  { name: "Total market (TAM)", value: 9, basis: "120,000 clinics × $75,000 software spend a year" },
  { name: "Serviceable market (SAM)", value: 2.4, basis: "Clinics with 5 to 50 doctors in the US and Canada" },
  { name: "Obtainable share (SOM)", value: 0.36, basis: "15% of SAM, our win rate in pilots so far" },
]
const props = {
  title: "We can win $0.36B a year of a $9B clinic software market",
  subtitle: "Annual clinic scheduling software spend, North America, 2029 estimate",
  tiers,
}

const marketSizing: Scenario = {
  id: "market-sizing-clinic-software",
  prompt:
    "Size our market on one slide: total market $9B (120,000 clinics × $75,000 a year), serviceable $2.4B (clinics with 5 to 50 doctors in the US and Canada), and $0.36B we can win (15% of SAM, our pilot win rate).",
  theme: "consulting",
  script: (slide) => insert(slide, props),
  landed: (end) => tiers.every(({ name }) => named(end, `Tier box: ${name}`) && named(end, `Tier: ${name}`)),
  wrong: (slide) => insert(slide, { ...props, tiers: tiers.map(({ name, value }) => ({ name, value })) }),
  reason: "tool",
}

export const marketSizingRow = diagramRow(marketSizing)
