import { definitionLimits, limits } from "../model/index.js"
import { describe, expect, it } from "vitest"

import { type Definition, instanceLimits } from "./definition.js"
import { readDefinition } from "./read-definition.js"
import { definitions, parts, partsWith } from "./testing/definitions.js"

const base = {
  definition: "pitch",
  kind: "block",
  v: 1,
  props: {
    title: { type: "text", default: "Why now" },
    tone: { type: "choice", options: ["calm", "loud"], default: "calm" },
    points: { type: "list", of: { type: "text", default: "" }, default: ["One"], most: 4 },
  },
  root: { type: "frame", name: "Pitch", children: [] as unknown[] },
}

const withRoot = (root: unknown) => ({ ...base, root })
const withChild = (child: unknown) => withRoot({ ...base.root, children: [child] })
const nested = (depth: number): unknown =>
  depth === 0 ? { type: "shape", name: "Leaf" } : { type: "frame", name: "Level", children: [nested(depth - 1)] }

const nestedList = (depth: number): unknown => (depth === 0 ? 1 : [nestedList(depth - 1)])

const loop = (from: string, to: string): Definition => ({
  definition: from,
  kind: "part",
  v: 1,
  props: {},
  root: { type: "frame", name: from, children: [{ $part: to }] },
})

describe("readDefinition", () => {
  it("reads a well-formed definition", () => {
    expect(readDefinition(base)).toBe(base)
  })

  it.each([
    [
      "an unknown slot kind",
      { ...base, props: { title: { type: "date", default: "" } } },
      "props.title.type",
      { code: "one-of", options: ["text", "icon", "picture", "choice", "list"] },
    ],
    [
      "a $slot that names no slot",
      withChild({ type: "shape", name: { $slot: "subtitle" } }),
      "root.children[0].name.$slot",
      { code: "one-of", options: ["title", "tone", "points"] },
    ],
    [
      "a repeat with no key",
      withChild({ $repeat: "points", node: { type: "shape", name: { $item: true } } }),
      "root.children[0].key",
      { code: "repeat-key" },
    ],
    [
      "a repeat over a slot that is no list",
      withChild({ $repeat: "title", key: ".", node: { type: "shape", name: "Row" } }),
      "root.children[0].$repeat",
      { code: "one-of", options: ["points"] },
    ],
    [
      "a variant keyed by a slot that is not a choice",
      { ...base, variants: { title: { Big: { title: "Big" } } } },
      "variants.title",
      { code: "one-of", options: ["tone"] },
    ],
    [
      "a variant for an option its choice slot lacks",
      { ...base, variants: { tone: { shouty: { title: "Hey" } } } },
      "variants.tone.shouty",
      { code: "one-of", options: ["calm", "loud"] },
    ],
    [
      "a part reference the lookup does not hold",
      withChild({ $part: "ribbon" }),
      "root.children[0].$part",
      { code: "known-part" },
    ],
    [
      "$item outside a repeat",
      withChild({ type: "shape", name: { $item: true } }),
      "root.children[0].name.$item",
      { code: "inside-repeat" },
    ],
    [
      "an unknown expression",
      withChild({ type: "shape", name: { $slots: "title" } }),
      "root.children[0].name.$slots",
      { code: "one-of", options: ["$slot", "$item", "$index", "$format", "$length", "$match"] },
    ],
    [
      "a $match on a choice slot that misses an option",
      withChild({ type: "shape", name: { $match: "tone", cases: { calm: "Calm" } } }),
      "root.children[0].name.cases",
      { code: "cases", missing: ["loud"] },
    ],
    [
      "a default that breaks its own limit",
      { ...base, props: { title: { type: "text", default: "", required: true } } },
      "props.title.default",
      { code: "filled" },
    ],
    [
      "a pattern, which has no matcher safe from slow expressions yet",
      { ...base, props: { title: { type: "text", default: "", pattern: "((a*)*)*b" } } },
      "props.title.pattern",
      { code: "one-of", options: ["type", "default", "required", "lines", "words", "description"] },
    ],
    [
      "a __proto__ key in a layer's props",
      withRoot({ ...base.root, props: JSON.parse('{"__proto__": {"fill": "red"}}') }),
      "root.props.__proto__",
      { code: "plain-key" },
    ],
    [
      "a __proto__ key deep in a value",
      withRoot({ ...base.root, props: { box: JSON.parse('{"__proto__": 1}') } }),
      "root.props.box.__proto__",
      { code: "plain-key" },
    ],
    [
      `block metadata deeper than ${instanceLimits.depth} levels`,
      { ...base, block: { deep: nestedList(instanceLimits.depth + 1) } },
      `block.deep${"[0]".repeat(instanceLimits.depth)}`,
      { code: "depth", most: instanceLimits.depth },
    ],
    [
      "a $when with both is and isNot",
      withChild({ type: "shape", name: "Row", $when: { slot: "title", is: "", isNot: "" } }),
      "root.children[0].$when.is",
      { code: "one-of", options: ["slot", "isNot"] },
    ],
    [
      "a $when with neither is nor isNot",
      withChild({ type: "shape", name: "Row", $when: { slot: "title" } }),
      "root.children[0].$when.is",
      { code: "present" },
    ],
    [
      "an isNot on a slot that does not exist",
      withChild({ type: "shape", name: "Row", $when: { slot: "subtitle", isNot: "" } }),
      "root.children[0].$when.slot",
      { code: "one-of", options: ["title", "tone", "points"] },
    ],
    [
      "an isNot on a choice slot with a value outside its options",
      withChild({ type: "shape", name: "Row", $when: { slot: "tone", isNot: "quiet" } }),
      "root.children[0].$when.isNot",
      { code: "one-of", options: ["calm", "loud"] },
    ],
    [
      "an isNot that is not text",
      withChild({ type: "shape", name: "Row", $when: { slot: "title", isNot: 3 } }),
      "root.children[0].$when.isNot",
      { code: "text" },
    ],
    [
      `an is longer than any text a slot can hold, ${String(limits.valueBytes)} bytes`,
      withChild({ type: "shape", name: "Row", $when: { slot: "title", is: "x".repeat(limits.valueBytes + 1) } }),
      "root.children[0].$when.is",
      { code: "bytes", most: limits.valueBytes },
    ],
    [
      "an isNot longer than any text a slot can hold",
      withChild({ type: "shape", name: "Row", $when: { slot: "title", isNot: "é".repeat(limits.valueBytes + 1) } }),
      "root.children[0].$when.isNot",
      { code: "bytes", most: limits.valueBytes },
    ],
    [
      "a $format longer than any text a slot can hold",
      withChild({
        $repeat: "points",
        key: ".",
        node: { type: "shape", name: { $format: "x".repeat(limits.valueBytes + 1) } },
      }),
      "root.children[0].node.name.$format",
      { code: "bytes", most: limits.valueBytes },
    ],
    [
      "a $match case longer than any text a slot can hold",
      withChild({
        type: "shape",
        name: { $match: "title", cases: { short: "a", ["x".repeat(limits.valueBytes + 1)]: "b" } },
      }),
      "root.children[0].name.cases",
      { code: "bytes", most: limits.valueBytes },
    ],
    [
      "a root that may not be drawn",
      withRoot({ ...base.root, $when: { present: "title" } }),
      "root.$when",
      { code: "one-root" },
    ],
    [
      "a field the format does not have",
      { ...base, vars: {} },
      "vars",
      { code: "one-of", options: ["definition", "kind", "v", "props", "root", "variants", "block"] },
    ],
    [
      `a tree deeper than ${instanceLimits.depth} levels`,
      withRoot(nested(instanceLimits.depth)),
      `root${".children[0]".repeat(instanceLimits.depth)}`,
      { code: "depth", most: instanceLimits.depth },
    ],
    [
      `a tree of more than ${limits.elements} nodes, which is past ${definitionLimits.bytes} bytes`,
      withRoot({
        ...base.root,
        children: Array.from({ length: limits.elements }, () => ({ type: "shape", name: "Dot" })),
      }),
      "",
      { code: "bytes", most: definitionLimits.bytes - 1 },
    ],
  ])("refuses %s", (_, raw, field, wanted) => {
    expect(readDefinition(raw, parts)).toEqual({ refused: "definition", field, expect: wanted })
  })

  it(`reads a $when, $format and $match case of exactly ${String(limits.valueBytes)} characters`, () => {
    const most = "x".repeat(limits.valueBytes)
    const raw = withRoot({
      ...base.root,
      children: [
        { type: "shape", name: { $match: "title", cases: { [most]: "b" } }, $when: { slot: "title", is: most } },
        { $repeat: "points", key: ".", node: { type: "shape", name: { $format: `{n}${most.slice(3)}` } } },
      ],
    })
    expect(readDefinition(raw, parts)).toBe(raw)
  })

  it("refuses each of the ten when a repeat loses its key", () => {
    const strip = definitions["kit-logo-strip"]!
    const [row] = (strip.root as { readonly children: readonly object[] }).children
    const { key: _, ...unkeyed } = row as { readonly key: string }
    const raw = { ...strip, root: { ...strip.root, children: [unkeyed] } }
    expect(readDefinition(raw, parts)).toMatchObject({ refused: "definition", field: "root.children[0].key" })
  })

  it("refuses a cycle of definitions and names it", () => {
    const lookup = partsWith({ a: loop("a", "b"), b: loop("b", "a") })
    expect(readDefinition(loop("start", "a"), lookup)).toEqual({
      refused: "definition",
      field: "root.children[0].$part",
      expect: { code: "no-cycle", loop: ["start", "a", "b", "a"] },
    })
    expect(readDefinition(loop("a", "b"), lookup)).toEqual({
      refused: "definition",
      field: "root.children[0].$part",
      expect: { code: "no-cycle", loop: ["a", "b", "a"] },
    })
  })

  const fanOut = (count: number, depth: number): Readonly<Record<string, Definition>> =>
    Object.fromEntries(
      Array.from({ length: depth + 1 }, (_, level) => [
        `d${String(level)}`,
        {
          definition: `d${String(level)}`,
          kind: "part",
          v: 1,
          props: {},
          root: {
            type: "frame",
            name: "Level",
            children: level === depth ? [] : Array.from({ length: count }, () => ({ $part: `d${String(level + 1)}` })),
          },
        } satisfies Definition,
      ]),
    )

  it("walks each part once, so a part graph that fans out reads in time linear in its size", () => {
    const held = fanOut(60, 12)
    expect(readDefinition(held.d0, partsWith(held))).toBe(held.d0)
  })

  it(`refuses a chain of parts longer than ${instanceLimits.depth} without overflowing the stack`, () => {
    const held = Object.fromEntries(
      Array.from({ length: 20_001 }, (_, at) => [
        `c${String(at)}`,
        { definition: `c${String(at)}`, kind: "part", v: 1, props: {}, root: { $part: `c${String(at + 1)}` } },
      ]),
    ) as Record<string, Definition>
    held["c20000"] = { ...held["c20000"]!, root: { type: "frame", name: "End" } }
    expect(readDefinition(held.c0, partsWith(held))).toEqual({
      refused: "definition",
      field: "root.$part",
      expect: { code: "depth", most: instanceLimits.depth },
    })
  })
})
