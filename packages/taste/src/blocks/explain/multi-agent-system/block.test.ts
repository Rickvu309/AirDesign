import { expect, it } from "vitest"
import { blockOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

type Entry = Readonly<Record<string, string>>
const listOf = (field: "elements" | "links") => blockOf("multi-agent-system")!.props[field]!.default as readonly Entry[]
const [elements, links] = [listOf("elements"), listOf("links")]
const team = (count: number, size: string) => {
  const [lead, agent, store] = ["Orchestrator", "Specialist agent", "Shared memory"].map((type) =>
    elements.find((part) => part.type === type)!,
  )
  const agents = Array.from({ length: count }, (_, at) => ({
    ...agent!,
    name: `Agent ${String(at + 1)}`,
    layer: `Lane ${String(at + 1)}`,
  }))
  return {
    size,
    elements: [lead!, ...agents, store!],
    links: agents.flatMap(({ name }) => [
      { from: lead!.name, to: name, says: "Ask work", over: "task" },
      { from: name, to: lead!.name, says: "Give work", over: "result" },
      { from: name, to: store!.name, says: "Save work", over: "write" },
    ]),
  }
}

it("draws past its lanes with notes, and refuses what is too tall or has no orchestrator", () => {
  expect(notedDraw("multi-agent-system", {}).notes).toEqual([])
  for (const [props, field, code, note] of [
    [team(1, "slide"), "elements", "block-form", "agent-architecture"],
    [team(6, "poster"), "elements", "block-count", "6 specialists are more than the 4"],
    [{ links: links.slice(1) }, "links", "block-form", "asks nothing of"],
    [{ links: links.filter(({ to }) => to !== "Planning lead") }, "links", "block-form", "returns nothing"],
    [{ links: links.map((link) => ({ ...link, says: "Go", over: "" })) }, "links", "block-form", "two words or more"],
  ] as const) {
    const drawn = notedDraw("multi-agent-system", props)
    expect(drawn, note).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({ field, code, note: expect.stringContaining(note) })
  }
  const five = notedDraw("multi-agent-system", team(5, "slide"))
  expect(five.notes).toContainEqual(expect.objectContaining({ note: expect.stringContaining("auto or poster") }))
  expect(five.refused).toMatch(/^elements: .*\d+ px more height/)
  expect(notedDraw("multi-agent-system", { elements: elements.slice(1) }).refused).toMatch(
    /exactly one part.*Orchestrator/,
  )
})
