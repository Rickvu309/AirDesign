import { expect, it } from "vitest"
import { blockOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

type Entry = Readonly<Record<string, string>>
const listOf = (field: "elements" | "links") => blockOf("mlops-lifecycle")!.props[field]!.default as readonly Entry[]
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
  expect(notedDraw("mlops-lifecycle", {}).notes).toEqual([])
  for (const [props, field, code, note] of [
    [chain(6), "elements", "block-count", "6 layers"],
    [
      { elements: elements.map((part) => (part.type === "Dataset" ? { ...part, type: "Part" } : part)) },
      "elements",
      "block-form",
      "type Dataset",
    ],
    [
      { elements: elements.map((part) => (part.type === "Endpoint" ? { ...part, type: "Part" } : part)) },
      "elements",
      "block-form",
      "type Endpoint",
    ],
    [{ links: links.filter(({ to }) => to !== "Training job") }, "links", "block-form", "back to Training"],
    [{ links: links.filter(({ to }) => !to!.includes("egistry")) }, "links", "block-form", "versioned model"],
    [{ links: links.map((link) => ({ ...link, says: "Go", over: "" })) }, "links", "block-form", "two words or more"],
  ] as const) {
    const drawn = notedDraw("mlops-lifecycle", props)
    expect(drawn, note).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({ field, code, note: expect.stringContaining(note) })
  }
  const tall = notedDraw("mlops-lifecycle", stack(6))
  expect(tall.notes).toContainEqual(expect.objectContaining({ code: "block-count" }))
  expect(tall.refused).toMatch(/^elements: .*\d+ px more height/)
})
