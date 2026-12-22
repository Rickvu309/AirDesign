import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { carriedGuides, carriedInstructions, carriedPages, instructions } from "./instructions.js"

it("guides agents through slide edits with execute, without the old tools or linked templates", () => {
  expect(instructions).toContain("airdesign_execute")
  expect(instructions).toContain("Start with airdesign_get_app_state")
  expect(instructions).not.toMatch(/airdesign_(create|list|edit|read)_decks?/)
  expect(instructions).not.toMatch(/Chart a series|clustered-chart|kind component|grammar 1/)
})

it("sends an outside agent to air-mode once, which brings every guide a deck needs", () => {
  expect(instructions).toContain(
    "Before designing, read `air-mode` with airdesign_read_skill: it brings every guide a deck needs at once.",
  )
  expect(instructions).not.toContain("Read the `execute` guide")
  expect(guide("air-mode")?.markdown).toContain("# Air mode")
})

it("names guides as guides and reserves skill for the tool name", () => {
  expect(instructions).not.toMatch(/\bskills?\b/i)
  expect(carriedInstructions().split("<guide")[0]).not.toMatch(/\bskills?\b/i)
})

it("carries air-mode, the deck playbook, execute and look word for word from the guide files", () => {
  expect(carriedGuides).toEqual(["air-mode", "new-deck", "execute", "look"])
  for (const name of carriedGuides)
    expect(carriedPages()).toContain(`<guide name="${name}">\n${guide(name)!.markdown}\n</guide>`)
  expect(carriedInstructions()).toContain("`air-mode`, `new-deck`, `execute` and `look` follow in full")
  expect(carriedInstructions()).toContain(carriedPages())
  expect(carriedInstructions()).not.toContain("Start with airdesign_get_app_state")
})
