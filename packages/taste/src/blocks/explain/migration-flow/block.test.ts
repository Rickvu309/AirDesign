import { expect, it } from "vitest"
import { blockOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

type Entry = Readonly<Record<string, string>>
const listOf = (field: "elements" | "links") => blockOf("migration-flow")!.props[field]!.default as readonly Entry[]
const [elements, links] = [listOf("elements"), listOf("links")]
const chain = (count: number, size?: string) => {
  const parts = Array.from({ length: count }, (_, at) => ({
    ...elements[0]!,
    name: `Part ${String(at + 1)}`,
    layer: `Stage ${String(at + 1)}`,
  }))
  return {
    ...(size === undefined ? {} : { size }),
    elements: parts,
    links: parts.slice(1).map(({ name }, at) => ({
      from: parts[at]!.name,
      to: name,
      says: "Sends rows",
      over: "S3",
    })),
  }
}
const stack = (count: number, size?: string) => {
  const { elements: parts, links: joins } = chain(count + 1, size)
  return {
    ...(size === undefined ? {} : { size }),
    elements: parts.map((part, at) => (at === 0 ? part : { ...part, layer: "Stage 2" })),
    links: joins.map((link) => ({ ...link, from: "Part 1" })),
  }
}

it("draws past its roles and stage count with notes, and refuses too tall a stage in px", () => {
  expect(notedDraw("migration-flow", {}).notes).toEqual([])
  for (const [props, field, code, note] of [
    [chain(6, "slide"), "elements", "block-count", "6 layers"],
    [chain(6, "slide"), "elements", "block-form", "6 stages are given"],
    [
      { elements: elements.map((part) => (part.type === "Migration tool" ? { ...part, type: "Part" } : part)) },
      "elements",
      "block-form",
      "type Migration tool",
    ],
    [{ elements: elements.map((part) => ({ ...part, does: "" })) }, "elements", "block-form", "transfer mode"],
    [
      { elements: elements.map((part) => (part.type === "Live" ? { ...part, type: "Part" } : part)) },
      "elements",
      "block-form",
      "type Live",
    ],
    [{ links: links.slice(0, -1) }, "links", "block-form", "live destination"],
    [{ links: links.map((link) => ({ ...link, says: "Go", over: "" })) }, "links", "block-form", "two words or more"],
  ] as const) {
    const drawn = notedDraw("migration-flow", props)
    expect(drawn, note).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({ field, code, note: expect.stringContaining(note) })
  }
  const tall = notedDraw("migration-flow", stack(6, "slide"))
  expect(tall.notes).toContainEqual(expect.objectContaining({ code: "block-count" }))
  expect(tall.refused).toMatch(/^elements: .*\d+ px more height/)
})
