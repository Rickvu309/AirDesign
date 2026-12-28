import { airaTools } from "@airdesign/catalog"
import { guide } from "@airdesign/agent"
import { expect, it } from "vitest"

import { airaMessages } from "./aira.js"
import { airaSystems } from "./aira-systems.js"

it("asks Aira for a summary on each execute call, a field its execute tool takes", () => {
  expect(airaSystems.deck).toContain("summary")
  const execute = airaTools.find((tool) => tool.name === "airdesign_execute")
  expect(execute?.input_schema).toMatchObject({ properties: { summary: { type: "string" } } })
})

it.each([
  ["deck", ["new-deck"]],
  ["page", ["new-ad", "ad", "new-page"]],
] as const)(
  "carries the guides every %s request reads, word for word, so Aira designs without reading them first",
  (product, playbooks) => {
    const system = airaSystems[product]
    const carried = [...system.matchAll(/<guide name="([a-z-]+)">/g)].map((each) => each[1]!)
    expect(carried).toEqual(["air-mode", ...playbooks, "execute", "look"])
    for (const name of carried) expect(system).toContain(guide(name, product)!.markdown)
    expect(system).not.toContain("Start with airdesign_get_app_state")
    expect(system).not.toContain("read the `air-mode` guide with airdesign_read_skill")
  },
)

it.each(["deck", "page"] as const)(
  "tells Aira on a %s to make a new file when the person asks for the other product",
  (product) => {
    expect(airaSystems[product]).toContain("makes decks and pages")
    expect(airaSystems[product]).toContain('createDeck({ name, product: "page", format })')
  },
)

it("hands Aira all she needs for a film of an app, so she reads no guide while the person waits", () => {
  const system = airaSystems.motion
  const carried = [...system.matchAll(/<guide name="([a-z-]+)">/g)].map((each) => each[1]!)
  expect(carried).toEqual(["film-quick", "film-moves"])
  for (const name of carried) expect(system).toContain(guide(name, "motion")!.markdown)
  expect(system).toContain("the opening shot only, because they look at an empty screen until it lands")
  expect(system).toContain("They are all you need for a film of an app")
  expect(system).not.toMatch(/`(air-mode|new-deck|execute|look)`/)
})

it("names no deck in the system prompt, so every deck shares it, and names the deck in the first message", () => {
  expect(airaSystems.deck).not.toMatch(/The deck for this conversation/)
  const asked = airaMessages("deckone", "deck", [
    { role: "user", content: "Make a deck about trees." },
    { role: "assistant", content: [{ type: "text", text: "Building it." }] },
    { role: "user", content: [{ type: "text", text: "Add a chart." }] },
  ])
  expect(asked).toEqual([
    {
      role: "user",
      content: [
        { type: "text", text: "The deck for this conversation is deckone." },
        { type: "text", text: "Make a deck about trees." },
      ],
    },
    { role: "assistant", content: [{ type: "text", text: "Building it." }] },
    { role: "user", content: [{ type: "text", text: "Add a chart." }] },
  ])
})
