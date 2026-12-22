import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const badgeAccess = {
  heading: "Door access checks badges and can notify security",
  subject: "Badge access",
  actors: [{ name: "Employee" }],
  cases: [{ name: "Enter a building" }, { name: "Verify a badge" }, { name: "Notify security" }],
  associations: [{ actor: "Employee", goal: "Enter a building" }],
  relations: [
    { from: "Enter a building", to: "Verify a badge", kind: "include" },
    { from: "Notify security", to: "Enter a building", kind: "extend" },
  ],
}

function useCaseScript(slide: string, props: typeof badgeAccess) {
  return `const v = variables({})
insert({ kind: "block", block: "use-case", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`
}

export const useCase: Scenario = {
  id: "use-case-badge-access",
  prompt:
    "Show what an employee can do with Badge access. Entering the building always verifies a badge. Notifying security is optional behaviour that extends entry. Draw both UML relations and the actor's association with entry.",
  theme: "consulting",
  script: (slide) => useCaseScript(slide, badgeAccess),
  landed: (end) => {
    const layers = doom.slidesOf(end).flatMap((slide) => doom.descendantsOf(end, slide.id))
    const goals = layers.filter((node) => doom.propOf(node, "geometry")?.kind === "ellipse")
    const subject = layers.find((node) => doom.propOf(node, "name") === "Subject: Badge access")
    const keywords = layers.flatMap((node) =>
      doom.propOf(node, "geometry")?.kind === "line" ? (doom.propOf(node, "text")?.chars ?? []) : [],
    )
    return (
      subject !== undefined &&
      goals.length === 3 &&
      goals.every((node) => doom.parentOf(node)?.id === subject.id) &&
      keywords.includes("«include»") &&
      keywords.includes("«extend»")
    )
  },
  wrong: (slide) =>
    useCaseScript(slide, {
      ...badgeAccess,
      relations: [badgeAccess.relations[0]!, { from: "Notify security", to: "Enter a building", kind: "include" }],
    }),
  reason: "landed",
}
