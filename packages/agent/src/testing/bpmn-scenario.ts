import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const expenseApproval = {
  heading: "Finance flags payouts with no bank reply after one day",
  pools: [{ name: "Finance" }, { name: "Bank" }],
  nodes: [
    { name: "Payout approved", label: "Approved", pool: "Finance", kind: "start", column: "1" },
    { name: "Send payout", pool: "Finance", kind: "task", column: "2" },
    { name: "After 1 day", pool: "Finance", kind: "timer", column: "3" },
    { name: "Bank replied?", label: "Bank reply?", pool: "Finance", kind: "exclusive", column: "4" },
    { name: "Payout closed", label: "Closed", pool: "Finance", kind: "end", column: "5" },
    { name: "Payout flagged", label: "Flagged", pool: "Finance", kind: "end", column: "5", row: "2" },
  ],
  flows: [
    { from: "Payout approved", to: "Send payout" },
    { from: "Send payout", to: "After 1 day" },
    { from: "After 1 day", to: "Bank replied?" },
    { from: "Bank replied?", to: "Payout closed", label: "Yes" },
    { from: "Bank replied?", to: "Payout flagged", label: "No" },
  ],
  messages: [{ from: "Send payout", to: "Bank", label: "Payout instruction" }],
}

const bpmnScript = (slide: string, props: typeof expenseApproval) => `
const v = variables({})
insert({ kind: "block", block: "bpmn-process", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`

export const bpmnProcess: Scenario = {
  id: "bpmn-process-payout",
  prompt:
    "Draw a BPMN collaboration for payouts between Finance and the Bank. Finance starts when a payout is approved and sends the Bank a payout instruction. Show the Bank as a black box. Finance waits one day at a timer event, then takes one of two paths depending on whether the bank replied. End by closing the payout if it did or flagging it if it did not.",
  theme: "consulting",
  script: (slide) => bpmnScript(slide, expenseApproval),
  landed: (end) => {
    const drawn = doom.slidesOf(end).flatMap(({ id }) => doom.descendantsOf(end, id))
    return (
      ["Pool: Finance", "Pool: Bank", "Step: After 1 day clock", "Step: Bank replied? exclusive"].every((name) =>
        drawn.some((node) => doom.propOf(node, "name") === name),
      ) &&
      drawn.some((node) => {
        const geometry = doom.propOf(node, "geometry")
        return (
          geometry?.kind === "line" && geometry.arrows[1] === "arrow" && doom.propOf(node, "stroke")?.dash === "dash"
        )
      })
    )
  },
  wrong: (slide) => bpmnScript(slide, { ...expenseApproval, messages: [] }),
  reason: "landed",
}
