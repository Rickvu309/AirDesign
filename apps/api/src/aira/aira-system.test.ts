import { airaTools } from "@airdesign/catalog"
import { guide } from "@airdesign/agent"
import { expect, it } from "vitest"

import { airaMessages, airaSystem } from "./aira.js"

it("asks Aira for a summary on each execute call, a field its execute tool takes", () => {
  expect(airaSystem).toContain("summary")
  const execute = airaTools.find((tool) => tool.name === "airdesign_execute")
  expect(execute?.input_schema).toMatchObject({ properties: { summary: { type: "string" } } })
})

it("carries the guides every deck request reads, word for word, so Aira designs without reading them first", () => {
  const carried = [...airaSystem.matchAll(/<guide name="([a-z-]+)">/g)].map((each) => each[1]!)
  expect(carried).toEqual(["air-mode", "new-deck", "execute", "look"])
  for (const name of carried) expect(airaSystem).toContain(guide(name)!.markdown)
  expect(airaSystem).not.toContain("Start with airdesign_get_app_state")
  expect(airaSystem).not.toContain("read the `air-mode` guide with airdesign_read_skill")
})

it("names no deck in the system prompt, so every deck shares it, and names the deck in the first message", () => {
  expect(airaSystem).not.toMatch(/The deck for this conversation/)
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
