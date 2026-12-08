import type { Fixture } from "../../../../testing/fixture.js"

export const goalTree = {
  sample: {
    goal: "Cut operating costs by 2027",
    measure: "Operating costs: target €48M, now €60M",
    subgoals: [
      {
        goal: "Reduce energy costs",
        measure: "Annual energy cost: target €7M, now €12M",
        join: "times",
        subgoals: [
          { goal: "Reduce store power use", measure: "Target 35 GWh/yr, now 40 GWh/yr" },
          { goal: "Lower the energy unit price", measure: "Target €0.20/kWh, now €0.30/kWh" },
        ],
      },
      {
        goal: "Reduce logistics costs",
        measure: "Annual logistics cost: target €16M, now €20M",
        subgoals: [
          {
            goal: "Reduce cost of loaded trips",
            measure: "Loaded trips: target €11M, now €13M (truck fill 80% vs 62%)",
          },
          {
            goal: "Reduce cost of empty return trips",
            measure: "Empty return trips: target €5M, now €7M (2.1M vs 3.4M empty miles)",
          },
        ],
      },
      { goal: "Reduce overhead costs", measure: "Annual overhead cost: target €25M, now €28M" },
    ],
  },
  parts: ["node", "branch", "progress-bar"],
  deviations: {
    "progress-bar": "Each sub-goal gives its own target, current value or status in words or numbers.",
  },
} satisfies Fixture
