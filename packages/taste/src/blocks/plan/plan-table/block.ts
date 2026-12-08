import { tableBlock } from "../../../families/tables/table.js"

export const planTable = tableBlock({
  name: "plan-table",
  root: "Plan",
  rowLabels: true,
  evidence: ["Actions, owners or scope priorities"],
  purpose: "Assign actions and owners.",
  minimum: { w: "{sizing.planTable.minimum.w}" },
  width: "{sizing.planTable.w}",
  guidance:
    "One action per row, verb first, with its owner and date, in date order. A work plan of open questions takes the columns Question, Hypothesis, Analysis, Source and Owner. Write every cell.",
  rows: [
    ["Action", "Owner", "Due, 2027"],
    ["Sign the two Benelux staffing agencies", "Jonas", "15 Jan"],
    ["Size demand by city and income band", "Ana", "29 Jan"],
    ["Price the first ten store leases", "Lea", "12 Feb"],
    ["Bring the launch plan to the board", "Ana", "26 Feb"],
  ],
})
