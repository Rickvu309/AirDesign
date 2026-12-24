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
  expect(guide("air-mode", "deck")?.markdown).toContain("# Air mode")
})

it("names guides as guides and reserves skill for the tool name", () => {
  expect(instructions).not.toMatch(/\bskills?\b/i)
  expect(carriedInstructions("deck").split("<guide")[0]).toMatch(/^AirDesign makes slide decks\.\n/)
  expect(carriedInstructions("deck").split("<guide")[0]).not.toMatch(/\bskills?\b/i)
})

it.each([
  ["deck", "new-deck", "new-page"],
  ["page", "new-page", "new-deck"],
] as const)("carries air-mode, the %s's playbook, execute and look word for word", (product, playbook, other) => {
  expect(carriedGuides[product]).toEqual(["air-mode", playbook, "execute", "look"])
  expect(carriedPages(product)).not.toContain(`<guide name="${other}">`)
  for (const name of carriedGuides[product])
    expect(carriedPages(product)).toContain(`<guide name="${name}">\n${guide(name, product)!.markdown}\n</guide>`)
  expect(carriedInstructions(product)).toContain(
    `\`air-mode\`, \`${playbook}\`, \`execute\` and \`look\` follow in full`,
  )
  expect(carriedInstructions(product)).toContain(carriedPages(product))
  expect(carriedInstructions(product)).not.toContain("Start with airdesign_get_app_state")
  expect(carriedInstructions(product).includes("with `page/` before its name")).toBe(product === "page")
})
