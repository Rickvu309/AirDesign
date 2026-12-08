import fc from "fast-check"
import { definitionLimits, limits } from "../model/index.js"
import { describe, expect, it } from "vitest"

import { type Definition, instanceLimits, type Parts } from "./definition.js"
import { expand } from "./expand.js"
import { readDefinition } from "./read-definition.js"

const ceiling = 250
const clock = (globalThis as unknown as { readonly performance: { now(): number } }).performance

type Case = { readonly definition: unknown; readonly props: unknown; readonly parts?: Record<string, unknown> }

function run({ definition, props, parts = {} }: Case) {
  const raw = JSON.parse(JSON.stringify(definition)) as unknown
  const held = JSON.parse(JSON.stringify(parts)) as Record<string, Definition>
  const lookup: Parts = (name) => (Object.hasOwn(held, name) ? held[name] : undefined)
  const given = JSON.parse(JSON.stringify(props)) as unknown
  const started = clock.now()
  const read = readDefinition(raw, lookup)
  const out = "refused" in read ? read : expand(read, given, lookup)
  return { out, ms: clock.now() - started }
}

function bounded(made: Case): unknown {
  const first = run(made)
  const again = run(made)
  expect(again.out).toEqual(first.out)
  expect(Math.min(first.ms, again.ms)).toBeLessThan(ceiling)
  return first.out
}

const text = { type: "text", default: "" }
const textList = { type: "list", of: text, default: [], most: limits.elements }
const frame = (children: readonly unknown[] = []) => ({ type: "frame", name: "F", children })
const block = (props: object, root: object, definition = "probe", kind = "block") => ({
  definition,
  kind,
  v: 1,
  props,
  root,
})
const repeat = (list: string, node: object) => ({ $repeat: list, key: ".", node })

const partReads = (rows: number, items: number, empty: string): Case => ({
  definition: block(
    { rows: textList, l: textList },
    frame([repeat("rows", { $part: "inner", props: { l: { $slot: "l" } } })]),
  ),
  props: {
    rows: Array.from({ length: rows }, (_, at) => `r${String(at)}`),
    l: Array.from({ length: items }, () => empty),
  },
  parts: { inner: block({ l: textList }, frame(), "inner", "part") },
})

const sixteen = Object.fromEntries(
  Array.from({ length: instanceLimits.fields }, (_, at) => [`f${String(at)}`, { type: "text", default: "d" }]),
)
const records = (count: number, given: number, node: object): Case => ({
  definition: block(
    { cards: { type: "list", of: sixteen, key: "f0", default: [{ f0: "k" }], most: limits.elements } },
    frame([repeat("cards", node)]),
  ),
  props: {
    cards: Array.from({ length: count }, (_, at) => ({
      ...Object.fromEntries(
        Object.keys(sixteen)
          .slice(0, given)
          .map((field) => [field, "x"]),
      ),
      f0: `k${String(at)}`,
    })),
  },
})

const scripts = ["한", "ﷺ", "ཱི", "é", "à́̂̕", "\u{1F600}", "İ", "k"]
const keys = (unit: string, count: number): Case => ({
  definition: block(
    {
      cards: {
        type: "list",
        of: { t: { type: "text", default: "k" } },
        key: "t",
        default: [{ t: "k" }],
        most: limits.elements,
      },
    },
    frame(),
  ),
  props: {
    cards: Array.from({ length: count }, (_, at) => ({ t: `${String(at)}${unit.repeat(200)}`.slice(0, limits.name) })),
  },
})

const choices = (options: number, tests: number): Case => ({
  definition: block(
    { c: { type: "choice", options: Array.from({ length: options }, (_, at) => `o${String(at)}`), default: "o0" } },
    frame(
      Array.from({ length: tests }, (_, at) => ({
        type: "shape",
        name: "S",
        $when: { slot: "c", is: `o${String(options - 1 - (at % 7))}` },
      })),
    ),
  ),
  props: { c: `o${String(options - 1)}` },
})

const matches = (depth: number, rows: number): Case => {
  let value: unknown = { $item: true }
  for (let at = 0; at < depth; at += 1) value = { $match: "c", cases: { a: value, b: "b", c: "c" } }
  return {
    definition: block(
      { l: textList, c: { type: "choice", options: ["a", "b", "c"], default: "a" } },
      frame([repeat("l", { type: "shape", name: value, $when: { slot: { $item: true }, isNot: "z" } })]),
    ),
    props: { l: Array.from({ length: rows }, (_, at) => `r${String(at)}`) },
  }
}

const chain = (length: number, fan: number): Case => ({
  definition: block({}, frame([{ $part: "p0" }])),
  props: {},
  parts: Object.fromEntries(
    Array.from({ length }, (_, at) => [
      `p${String(at)}`,
      block(
        {},
        frame(at === length - 1 ? [] : Array.from({ length: fan }, () => ({ $part: `p${String(at + 1)}` }))),
        `p${String(at)}`,
        "part",
      ),
    ]),
  ),
})

const hidden = (rows: number, parts: number): Case => ({
  definition: block(
    {
      l: {
        type: "list",
        of: text,
        default: Array.from({ length: rows }, (_, at) => String(at)),
        most: limits.elements,
      },
      on: { type: "choice", options: ["no", "yes"], default: "no" },
    },
    frame([
      repeat("l", { $part: "inner", $when: { slot: "on", is: "yes" } }),
      ...Array.from({ length: parts }, () => ({ $part: "inner" })),
    ]),
  ),
  props: {},
  parts: {
    inner: block(
      {
        l: {
          type: "list",
          of: text,
          default: Array.from({ length: 3000 }, (_, at) => String(at)),
          most: limits.elements,
        },
      },
      frame(),
      "inner",
      "part",
    ),
  },
})

describe(`any definition and props inside the caps expand or are refused in under ${String(ceiling)} ms, the same each time`, () => {
  it("passes lists into parts row after row", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 4_000 }),
        fc.integer({ min: 0, max: 4_999 }),
        fc.constantFrom("", "a", "é"),
        (rows, items, empty) => {
          bounded(partReads(rows, items, empty))
        },
      ),
      { numRuns: 12 },
    )
  })

  it("reads records that give one field and default the rest, or give every field", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 4_999 }),
        fc.integer({ min: 1, max: instanceLimits.fields }),
        (count, given) => {
          bounded(
            records(count, given, {
              type: "shape",
              name: { $format: "{n}" },
              $when: { slot: { $item: "f1" }, isNot: "z" },
            }),
          )
        },
      ),
      { numRuns: 12 },
    )
  })

  it("folds keys in scripts that normalise heavily", () => {
    fc.assert(
      fc.property(fc.constantFrom(...scripts), fc.integer({ min: 1, max: 4_999 }), (unit, count) => {
        bounded(keys(unit, count))
      }),
      { numRuns: 12 },
    )
  })

  it("tests a choice of many options again and again", () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 4_000 }), fc.integer({ min: 1, max: 4_000 }), (options, tests) => {
        bounded(choices(options, tests))
      }),
      { numRuns: 12 },
    )
  })

  it("chains $match on every row", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: instanceLimits.depth }),
        fc.integer({ min: 1, max: 4_999 }),
        (depth, rows) => {
          bounded(matches(depth, rows))
        },
      ),
      { numRuns: 12 },
    )
  })

  it("chains and fans parts", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 64 }), fc.integer({ min: 1, max: 60 }), (length, fan) => {
        bounded(chain(length, fan))
      }),
      { numRuns: 12 },
    )
  })

  it("hides rows of parts that read large defaults", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4_999 }), fc.integer({ min: 0, max: 400 }), (rows, parts) => {
        bounded(hidden(rows, parts))
      }),
      { numRuns: 12 },
    )
  })
})

describe("the slowest inputs the search found", () => {
  const budget = { refused: "definition", field: "root", expect: { code: "bytes", most: limits.body } }
  const given = { refused: "props", expect: { code: "bytes", most: definitionLimits.bytes - 1 } }

  it.each([
    ["200 rows each passing 4,999 empty texts into a part", partReads(200, 4_999, ""), budget],
    ["2,000 rows each passing 499 empty texts into a part", partReads(2_000, 499, ""), budget],
    [
      "4,999 records giving all 16 fields",
      records(4_999, instanceLimits.fields, { type: "shape", name: { $format: "R {n}" } }),
      given,
    ],
    ["4,999 records giving only the key", records(4_999, 1, { type: "shape", name: { $format: "{n}" } }), given],
    ["Hangul keys up to the cap on given values", keys("한", 4_999), given],
    ["keys of reordered marks up to the cap", keys("à́̂̕", 4_999), given],
    [
      "4,999 hidden rows and 400 parts that each read 3,000 defaults",
      hidden(4_999, 400),
      { refused: "definition", field: "root" },
    ],
    ["64 parts chained, each placing the next 60 times", chain(64, 60), { refused: "definition" }],
  ] as const)("%s", (_, made, wanted) => {
    expect(bounded(made)).toMatchObject(wanted)
  })
})
