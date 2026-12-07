import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const insert = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "cost-curve", parent: "${slide}", ...${JSON.stringify(props)} })`

const named = (end: doom.Doom, name: string) => looksOf(end).some(({ node }) => doom.propOf(node, "name") === name)

const smelters = [
  ["Gulf smelters", [6.2, 1650]],
  ["Northbay", [1.1, 1720]],
  ["Canada", [3.0, 1780]],
  ["China coal-fired", [9.5, 2050]],
  ["Europe", [2.4, 2380]],
  ["China hydro", [4.0, 2210]],
] as const

const props = {
  title: "Northbay's smelter stays in the money with $660/t to spare",
  subtitle: "Primary aluminium smelting, 2027 forecast, business cost per tonne, $",
  demand: 24,
  demandLabel: "Demand 2027",
  focus: "Northbay",
  per: "/t",
  unit: "Mt",
  costTitle: "Business cost, $/t",
  capacityTitle: "Bar width: capacity, Mt a year",
}

const costCurve: Scenario = {
  id: "cost-curve-aluminium",
  prompt:
    "Show where our Northbay smelter sits on the 2027 aluminium cost curve. Capacity in Mt a year and business cost in $/t: Gulf smelters 6.2 at 1,650, Northbay 1.1 at 1,720, Canada 3.0 at 1,780, China coal-fired 9.5 at 2,050, China hydro 4.0 at 2,210, Europe 2.4 at 2,380. Demand is 24 Mt.",
  theme: "consulting",
  script: (slide) => insert(slide, { ...props, suppliers: smelters }),
  landed: (end) =>
    ["Bar: Northbay", "Bar: Europe", "Demand", "Clearing price", "Cost: Northbay"].every((name) => named(end, name)),
  wrong: (slide) => insert(slide, { ...props, suppliers: smelters.map(([name, [capacity]]) => [name, [capacity]]) }),
  reason: "tool",
}

export const costCurveRow = diagramRow(costCurve)
