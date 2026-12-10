import fc from "fast-check"
import { describe, expect, it } from "vitest"

import type { Definition, DefinitionNode, Layer, Slot } from "./definition.js"
import { type Expanded, expand } from "./expand.js"
import { isInstanceFault } from "./refused.js"
import { sameValue } from "../model/index.js"
import { definitions, parts, resolve } from "./testing/definitions.js"

const words = fc.stringMatching(/^[A-Z][a-z]{0,8}( [a-z]{1,8}){0,2}$/u)
const hash = "a".repeat(64)

function slotArbitrary(slot: Slot): fc.Arbitrary<unknown> {
  switch (slot.type) {
    case "text":
      return words
    case "icon":
      return fc.constant(slot.default)
    case "picture":
      return fc.constantFrom("", hash)
    case "choice":
      return fc.constantFrom(...slot.options)
    case "list":
      return fc.uniqueArray(words, { minLength: Math.max(1, slot.least ?? 0), maxLength: slot.most })
  }
}

const propsOf = (definition: Definition) =>
  fc.record(Object.fromEntries(Object.entries(definition.props).map(([name, slot]) => [name, slotArbitrary(slot)])))

function expanded(definition: Definition, given: object): Expanded {
  const result = expand(definition, given, parts, resolve)
  if (isInstanceFault(result)) throw new Error(JSON.stringify(result))
  return result
}

const hasRepeat = (node: DefinitionNode): boolean =>
  "$repeat" in node || (node.children ?? []).some((child) => hasRepeat(child))

function pairs(node: DefinitionNode, layer: Layer): readonly (readonly [DefinitionNode, Layer])[] {
  if ("$repeat" in node) return []
  const children = node.children ?? []
  return [[node, layer], ...children.flatMap((child, at) => pairs(child, layer.children![at]!))]
}

const own = (layer: Layer) => ({ ...layer, children: undefined })

function reads(node: DefinitionNode, slot: string): boolean {
  const said = JSON.stringify({ ...node, children: undefined })
  return ["$slot", "$match", "present", "slot"].some((key) => said.includes(`"${key}":${JSON.stringify(slot)}`))
}

const stripNames = (layer: Layer): unknown => ({
  ...layer,
  name: undefined,
  children: layer.children?.map(stripNames),
})

describe("expanding a definition", () => {
  it.each(Object.keys(definitions))("%s gives the same tree for the same props", (name) => {
    const definition = definitions[name]!
    fc.assert(
      fc.property(propsOf(definition), (given) => {
        expect(expanded(definition, given)).toEqual(expanded(definition, given))
      }),
    )
  })

  const flat = Object.keys(definitions).filter((name) => !hasRepeat(definitions[name]!.root))

  it.each(flat)("%s changes only the layers that read a changed slot", (name) => {
    const definition = definitions[name]!
    const texts = Object.keys(definition.props).filter((slot) => definition.props[slot]!.type === "text")
    fc.assert(
      fc.property(propsOf(definition), fc.constantFrom(...texts), words, (given, slot, next) => {
        fc.pre(next !== given[slot])
        const before = pairs(definition.root, expanded(definition, given).layer)
        const after = pairs(definition.root, expanded(definition, { ...given, [slot]: next }).layer)
        const changed = before.filter(([, layer], at) => !sameValue(own(layer), own(after[at]![1])))
        expect(changed.length).toBeGreaterThan(0)
        for (const [node] of changed) expect(reads(node, slot)).toBe(true)
      }),
    )
  })

  it.each([
    ["kit-logo-strip", "logos"],
    ["kit-partner-wall", "partners"],
  ])("%s keeps each row's key and words when its list is reordered", (name, slot) => {
    const definition = definitions[name]!
    const list = propsOf(definition).map((given) => given[slot] as readonly string[])
    fc.assert(
      fc.property(
        list.chain((items) =>
          fc.tuple(fc.constant(items), fc.shuffledSubarray([...items], { minLength: items.length })),
        ),
        ([items, reordered]) => {
          const rowsOf = (given: readonly string[]) =>
            new Map(expanded(definition, { [slot]: given }).layer.children!.map((row) => [row.key, stripNames(row)]))
          const before = rowsOf(items)
          const after = rowsOf(reordered)
          expect([...after.keys()]).toEqual(reordered.map((item) => `${slot}:${item}`))
          expect(new Map([...after].sort())).toEqual(new Map([...before].sort()))
        },
      ),
    )
  })
})
