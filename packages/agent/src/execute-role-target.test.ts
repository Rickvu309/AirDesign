import { readDeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { newPlan, runOperation } from "./execute-ops.js"
import { memoryDecks } from "./testing/memory-decks.js"

function planned(role?: "title" | "subtitle" | "body") {
  const { doom: fold } = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        name: "Slide",
        children:
          role === undefined
            ? []
            : [{ type: "shape", name: role, props: { role, text: doom.textFromMarkdown("Before", "body") } }],
      },
    ],
  })
  const slide = doom.slidesOf(fold)[0]!.id
  const deck = readDeckId("role-target")
  if (!deck.ok) throw new Error("Invalid fixture deck id")
  const opened = { ...deck, fold, rev: fold.rev }
  const plan = newPlan(
    opened,
    memoryDecks(() => fold),
    "role-read",
    { id: "aira" },
    undefined,
    new Set(),
  )
  return { plan, slide, id: doom.childrenOf(fold, slide)[0]?.id }
}

it.each(["title", "subtitle", "body"] as const)("reads the %s that an earlier edit targeted", async (role) => {
  const { plan, slide, id } = planned(role)
  const target = `${slide}.${role}`
  await runOperation(plan, "update", { target, text: "After" })
  await expect(runOperation(plan, "get", { target })).resolves.toMatchObject({ id, nodes: [{ id, text: "After" }] })
})

it("names the slide and the role when the role has no layer", async () => {
  const { plan, slide } = planned()
  await expect(runOperation(plan, "get", { target: `${slide}.subtitle` })).rejects.toMatchObject({
    answer: {
      refusal: "field",
      field: "target",
      node: slide,
      note: expect.stringContaining(`Slide ${slide} has no subtitle`),
    },
  })
})

it("asks for a slide id in place of a wildcard role", async () => {
  const { plan } = planned("title")
  await expect(runOperation(plan, "get", { target: "*.title" })).rejects.toMatchObject({
    answer: {
      refusal: "field",
      field: "target",
      fault: "form",
      note: expect.stringContaining("A slide id, then .title, .subtitle or .body."),
    },
  })
})

it("screenshots the slide holding the targeted role", async () => {
  const { plan, slide } = planned("title")
  await runOperation(plan, "screenshot", { target: `${slide}.title` })
  expect(plan.shots).toEqual([{ slide }])
})
