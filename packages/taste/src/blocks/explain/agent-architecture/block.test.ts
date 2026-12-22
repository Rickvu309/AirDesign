import { expect, it } from "vitest"
import { blockOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

type Entry = Readonly<Record<string, string>>
const listOf = (field: "elements" | "links") => blockOf("agent-architecture")!.props[field]!.default as readonly Entry[]
const [elements, links] = [listOf("elements"), listOf("links")]

it("draws other roles with notes, and refuses too tall a stage in px", () => {
  expect(notedDraw("agent-architecture", {}).notes).toEqual([])
  for (const [props, field, code, note] of [
    [
      { elements: elements.map((part) => (part.type === "Tool" ? { ...part, type: "Agent" } : part)) },
      "elements",
      "block-form",
      "multi-agent-system",
    ],
    [
      { elements: elements.map((part) => (part.type === "Guardrail" ? { ...part, type: "Part" } : part)) },
      "elements",
      "block-form",
      "type Guardrail",
    ],
    [
      { elements: elements.map((part) => (part.type === "Tool" ? { ...part, type: "Part" } : part)) },
      "elements",
      "block-form",
      '"Order lookup" has none of the types',
    ],
    [{ links: links.filter(({ from }) => from !== "Order lookup") }, "links", "block-form", "returns nothing"],
    [{ links: links.filter(({ to }) => to !== "Order lookup") }, "links", "block-form", "no link runs from"],
    [{ links: links.map((link) => ({ ...link, says: "Go", over: "" })) }, "links", "block-form", "two words or more"],
  ] as const) {
    const drawn = notedDraw("agent-architecture", props)
    expect(drawn, note).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({ field, code, note: expect.stringContaining(note) })
  }
  const tools = Array.from({ length: 7 }, (_, at) => ({ ...elements.at(-1)!, name: `Tool ${String(at + 1)}` }))
  const crowded = notedDraw("agent-architecture", {
    elements: [...elements.slice(0, -1), ...tools, elements.at(-1)!],
    links: [
      ...links,
      ...tools.map(({ name }) => ({ from: "Support agent", to: name, says: "Asks tool", over: "call" })),
    ],
  })
  expect(crowded.notes).toContainEqual(expect.objectContaining({ code: "block-count" }))
  expect(crowded.refused).toMatch(/^elements: .*\d+ px more height/)
})
