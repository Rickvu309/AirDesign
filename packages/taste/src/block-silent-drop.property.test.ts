import type * as doom from "@airdesign/doom"
import fc from "fast-check"
import { expect, it } from "vitest"

import { blockDefinitions } from "./catalog/index.js"
import { BlockPropertyError, block, blocks, formats, style } from "./index.js"

const { theme } = style("consulting")!
const size = formats[0]!.size
const marker = "Zqxmarker"
const notText = /color|icon|logo|form|style|shape|unit|align|kind|side|focus/i

const droppedToday = new Set(["location-map.insetTitle"])
const outlined = new Set(["sound-effect.text"])
const droppedOnce = [
  "forest-plot.pooledMethod",
  "waffle.rest",
  "pipeline.transfer",
  "api-example.requestField",
  "api-example.responseField",
  "cubes.word",
]

const textFields = blocks().flatMap(({ name }) =>
  Object.entries(blockDefinitions.get(name)!.props)
    .filter(([field, prop]) => typeof prop.default === "string" && prop.type !== "picture" && !notText.test(field))
    .map(([field]) => `${name}.${field}`),
)

const drawnText = (node: doom.TreeNode): string[] => {
  const own = (node.props as { text?: { chars?: string } | string }).text
  const chars = typeof own === "string" ? own : own?.chars
  return [...(chars ? [chars] : []), ...((node.children ?? []) as doom.TreeNode[]).flatMap(drawnText)]
}

const letterNames = (node: doom.TreeNode): string[] => [
  ...(node.type === "shape" && node.name !== undefined && !/ (?:rim|edge)$/.test(node.name)
    ? [node.name.split(" ")[0]!]
    : []),
  ...((node.children ?? []) as doom.TreeNode[]).flatMap(letterNames),
]

const given = (named: string) => {
  const [name, field] = named.split(".") as [string, string]
  try {
    const tree = block(name, { [field]: marker }, { theme, size })
    const drawn = outlined.has(named)
      ? letterNames(tree).join("") === marker.toUpperCase()
      : drawnText(tree).some((text) => text.includes(marker))
    return { field, drawn, refused: undefined }
  } catch (error) {
    if (error instanceof BlockPropertyError) return { field, drawn: false, refused: error.field }
    throw error
  }
}

it("draws or refuses any text an agent gives a block, never drops it", () => {
  fc.assert(
    fc.property(fc.constantFrom(...textFields), (named) => {
      const { drawn, refused } = given(named)
      expect(drawn || refused !== undefined || droppedToday.has(named), `${named} was neither drawn nor refused`).toBe(
        true,
      )
    }),
    { numRuns: 150 },
  )
  expect(textFields.length).toBeGreaterThan(500)
}, 60_000)

it.each(droppedOnce)("draws or refuses %s, which once dropped silently", (named) => {
  const { field, drawn, refused } = given(named)
  expect(drawn || refused === field).toBe(true)
})
