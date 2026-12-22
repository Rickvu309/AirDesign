import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

function drawnOf(end: doom.Doom) {
  return [...end.nodes.values()].flatMap((node) =>
    doom.onDeck(end.nodes, node.id) && node.type !== "deck" && node.type !== "slide"
      ? [{ node, text: doom.propOf(node, "text")?.chars ?? "" }]
      : [],
  )
}

const paymentClasses = [
  { name: "PaymentMethod", kind: "interface", operations: "+charge(sum: Money): Receipt" },
  { name: "CardPayment", attributes: "-token: CardToken", operations: "+charge(sum: Money): Receipt" },
]
const paymentLinks = [{ from: "CardPayment", to: "PaymentMethod", kind: "realisation" }]
const classScript = (slide: string, classifiers: typeof paymentClasses) => `
const v = variables({})
insert({ kind: "block", block: "class-diagram", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, heading: "Card payments implement the payment contract", classifiers: ${JSON.stringify(classifiers)}, links: ${JSON.stringify(paymentLinks)} })`

export const classDiagram: Scenario = {
  id: "class-diagram-payment-contract",
  prompt:
    "Draw a UML class diagram for our payment module. CardPayment implements the PaymentMethod interface and keeps its CardToken private. Both expose a public charge operation that takes an amount called sum of type Money and returns a Receipt. Show the operation signatures and use UML realisation notation.",
  theme: "technical",
  script: (slide) => classScript(slide, paymentClasses),
  landed: (end) => {
    const drawn = drawnOf(end)
    return (
      drawn.filter(({ text }) => text === "+charge(sum: Money): Receipt").length === 2 &&
      drawn.some(({ text }) => text === "«interface»") &&
      drawn.some(({ node }) => {
        const stroke = doom.propOf(node, "stroke")
        const geometry = doom.propOf(node, "geometry")
        return (
          stroke?.dash === "dash" &&
          geometry?.kind === "line" &&
          "node" in geometry.end &&
          doom.propOf(end.nodes.get(geometry.end.node), "geometry")?.kind === "path"
        )
      })
    )
  },
  wrong: (slide) =>
    classScript(
      slide,
      paymentClasses.map((item) => ({ ...item, operations: "" })),
    ),
  reason: "landed",
}
