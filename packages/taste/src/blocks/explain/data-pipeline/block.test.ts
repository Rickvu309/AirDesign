import { expect, it } from "vitest"
import { blockOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

type Entry = Readonly<Record<string, string>>
const listOf = (field: "elements" | "links") => blockOf("data-pipeline")!.props[field]!.default as readonly Entry[]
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
  expect(notedDraw("data-pipeline", {}).notes).toEqual([])
  for (const [props, field, code, note] of [
    [chain(6, "slide"), "elements", "block-count", "6 layers"],
    [
      { elements: elements.map((part) => (part.type === "Dataset" ? { ...part, type: "Part" } : part)) },
      "elements",
      "block-form",
      "type Dataset",
    ],
    [
      { elements: elements.map((part) => ({ ...part, does: "" })) },
      "elements",
      "block-form",
      "does not say what it does",
    ],
    [{ links: links.slice(0, -1) }, "links", "block-form", "output dataset"],
    [{ links: links.map((link) => ({ ...link, says: "Go", over: "" })) }, "links", "block-form", "two words or more"],
  ] as const) {
    const drawn = notedDraw("data-pipeline", props)
    expect(drawn, note).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({ field, code, note: expect.stringContaining(note) })
  }
  const tall = notedDraw("data-pipeline", stack(6, "slide"))
  expect(tall.notes).toContainEqual(expect.objectContaining({ code: "block-count" }))
  expect(tall.refused).toMatch(/^elements: .*\d+ px more height/)
})
