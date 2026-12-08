import { expect, it } from "vitest"

const statement = {
  definition: "statement",
  kind: "block",
  v: 1,
  props: {
    kicker: { type: "text", default: "The ask" },
    statement: { type: "text", default: "We need $14M" },
  },
  root: {
    type: "frame",
    name: "Statement",
    children: [
      { $part: "kicker", $when: { present: "kicker" }, props: { text: { $slot: "kicker" } } },
      { $part: "header", props: { text: { $slot: "statement" } } },
    ],
  },
}

it("places a definition written as data as ordinary layers through the pack's door", async () => {
  const { expand, readDefinition, isInstanceFault } = await import("./index.js")
  const parts = (name: string) => (props: Readonly<Record<string, unknown>>) => ({
    type: "shape" as const,
    name,
    props,
  })
  const definition = readDefinition(statement, parts)
  if (isInstanceFault(definition)) throw new Error(JSON.stringify(definition))
  expect(expand(definition, { kicker: "" }, parts)).toEqual({
    layer: {
      type: "frame",
      name: "Statement",
      children: [{ type: "shape", name: "header", props: { text: "We need $14M" } }],
    },
    props: { kicker: "", statement: "We need $14M" },
  })
})
