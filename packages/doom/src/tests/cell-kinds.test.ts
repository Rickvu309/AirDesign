import { describe, expect, it } from "vitest"
import {
  type Cell,
  type Node,
  type PropName,
  type WriteKey,
  cellOf,
  changedByHand,
  definitionWriteKey,
  handWriteKey,
  keptByHand,
  nodeId,
  props,
  readWriteKey,
  rev,
  storedShape,
  themeKeys,
  unmarkedHandEdit,
  valueWriteKey,
} from "../model/index.js"

const oldHandEdits = new Set(["text", "fills", "strokes", "hidden", "opacity", "motion"])
const oldRootPlacement = new Set(["box", "sizing", "cell", "plot", "graph", "absolute", "name", "locked"])
const oldKept = (prop: string, root: boolean) => oldHandEdits.has(prop) || (root && oldRootPlacement.has(prop))
const oldFamily = (key: string) =>
  key.startsWith("theme.")
    ? "theme"
    : key.startsWith("definitions.")
      ? "definitions"
      : key.startsWith("values.")
        ? "values"
        : key.startsWith("hand.")
          ? "hand"
          : undefined
const oldUnmarked = (node: Node | undefined, prop: string) => {
  if (!oldHandEdits.has(prop)) return false
  const hand: Readonly<Record<string, true>> = (node as { hand?: Record<string, true> } | undefined)?.hand ?? {}
  return hand[prop] !== true && !Object.keys(hand).some((field) => field.startsWith(`${prop}.`))
}
const oldChanged = (key: string, node: Node | undefined, root: boolean) =>
  key !== "origin" &&
  key !== "bound" &&
  !(root && key === "parent") &&
  oldFamily(key) !== "hand" &&
  (!oldKept(key, root) || oldUnmarked(node, key))

const familyOf = (cell: Cell) =>
  cell.kind === "mark"
    ? "hand"
    : cell.kind === "value"
      ? "values"
      : cell.kind === "definition"
        ? "definitions"
        : cell.kind === "theme"
          ? "theme"
          : undefined

type Shape = { readonly props: { readonly hand: { readonly hand: { readonly fields: readonly string[] } } } }
const handFields = (storedShape() as Shape).props.hand.hand.fields
const keys: readonly WriteKey[] = [
  ...(Object.keys(props) as PropName[]),
  ...themeKeys,
  ...handFields.map(handWriteKey),
  valueWriteKey("color.brand"),
  valueWriteKey("number.chart.max"),
  definitionWriteKey("deck/kpi@3"),
]
const hostile = [
  "hand.",
  "hand..x",
  "hand.origin",
  "hand.hand.fills",
  "values.hand.x",
  "definitions.hand.fills",
  "theme.hand",
  "__proto__",
  "constructor",
  "toString",
  "hasOwnProperty",
  "Hand.fills",
  "HAND.fills",
  "hand․fills",
  "hand．fills",
  "hand·fills",
  ".hand",
  "",
  "hand",
  "theme",
  `hand.${"x".repeat(20_000)}`,
  `values.${"a".repeat(20_000)}`,
]

const node = (hand: Readonly<Record<string, true>> | undefined) =>
  ({ id: nodeId("n:1"), rev: rev(1), type: "shape", ...(hand === undefined ? {} : { hand }) }) as Node

describe("one classifier for every write and cell key", () => {
  it("classifies every key a write or a revision can hold, in the family its old prefix test named", () => {
    for (const key of keys) {
      const cell = cellOf(key)
      expect(cell, key).toBeDefined()
      expect(familyOf(cell), key).toBe(oldFamily(key))
    }
  })

  it("keeps by hand exactly the fields the old hand lists kept, and nothing that is not a field", () => {
    for (const key of keys)
      for (const root of [true, false]) {
        const cell = cellOf(key)
        expect(cell.kind === "field" && keptByHand(cell.prop, root), `${key} ${String(root)}`).toBe(
          oldFamily(key) === undefined && oldKept(key, root),
        )
      }
  })

  it("counts a later write inside a block as a hand change exactly as keep-link did, the block's own move not among them", () => {
    const marked = [undefined, { fills: true }, { "text.chars": true }, { block: true }] as const
    for (const key of keys)
      for (const root of [true, false])
        for (const hand of marked)
          expect(changedByHand(cellOf(key), node(hand), root), `${key} ${String(root)}`).toBe(
            oldChanged(key, node(hand), root),
          )
    for (const prop of ["text", "fills", "opacity", "radius", "box"] as const)
      for (const hand of marked) expect(unmarkedHandEdit(node(hand), prop)).toBe(oldUnmarked(node(hand), prop))
  })

  it("classifies hostile keys the way the old prefix tests did, and the reader still refuses them", () => {
    for (const key of hostile) {
      const cell = cellOf(key)
      expect(cell === undefined ? undefined : familyOf(cell), key).toBe(oldFamily(key))
      if (cell === undefined) expect(Object.hasOwn(props, key), key).toBe(false)
      expect(readWriteKey(key), key).toBe(key === "hand" || key === "theme" ? key : undefined)
    }
  })
})
