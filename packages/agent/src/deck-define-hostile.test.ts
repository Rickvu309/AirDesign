import * as doom from "@airdesign/doom"
import { newDeckTheme } from "@airdesign/taste"
import { expect, it } from "vitest"

import { definitionRefused } from "./deck-define.js"
import { agent } from "./testing/block-size.js"

const grown = doom.doomFromTree({ theme: newDeckTheme, size: { w: 1920, h: 1080 }, slides: [{ children: [] }] })
const deck = doom.deckNode(grown.doom)!.id
const frame = (name: string, extra: Record<string, unknown> = {}) => ({ type: "frame", name, ...extra })
const entry = (name: string, v: number, root: unknown, props: unknown = {}) => ({
  definition: name,
  kind: "block",
  v,
  props,
  root,
})
const nested = (depth: number, leaf: unknown, key: string) => {
  let value = leaf
  for (let at = 0; at < depth; at += 1) value = { [key]: value }
  return value
}
const chain = (length: number) =>
  Object.fromEntries(
    Array.from({ length }, (_, at) => [
      `deck/c${String(at)}@1`,
      entry(`deck/c${String(at)}`, 1, at + 1 < length ? { $part: `deck/c${String(at + 1)}@1` } : frame("End")),
    ]),
  )

let sent = 0
function landing(fold: doom.Doom, values: Readonly<Record<string, unknown>>) {
  const raw = {
    once: `hostile${String((sent += 1))}`,
    author: { kind: "agent", id: "outside", run: `r${String(sent)}` },
    phase: "start",
    writes: Object.entries(values).map(([key, value]) => ({ node: deck, prop: `definitions.${key}`, value })),
  }
  const read = doom.readEdit(raw, fold)
  if (doom.isRefusal(read)) return { refused: `edit ${read.refused}` }
  const fault = definitionRefused(fold, read.writes)
  if (fault !== undefined) return { refused: fault.note }
  const landed = doom.applyEdit(fold, { ...read, rev: doom.rev(fold.rev + 1) })
  return doom.isRefusal(landed) ? { refused: `land ${landed.refused}` } : { landed }
}

const big = (bytes: number, name: string) =>
  entry(
    name,
    1,
    frame("Card", {
      children: [
        {
          type: "shape",
          name: "Words",
          props: {
            text: { chars: "x".repeat(bytes), spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" },
          },
        },
      ],
    }),
  )

const hostile: readonly (readonly [string, Readonly<Record<string, unknown>>])[] = [
  ["a definition naming itself", { "deck/self@1": entry("deck/self", 1, { $part: "deck/self@1" }) }],
  [
    "two definitions naming each other",
    {
      "deck/a@1": entry("deck/a", 1, { $part: "deck/b@1" }),
      "deck/b@1": entry("deck/b", 1, { $part: "deck/a@1" }),
    },
  ],
  ["a chain of 64 definitions", chain(64)],
  ["one of our code parts", { "deck/card@1": entry("deck/card", 1, { $part: "header" }) }],
  ["JSON 200 deep", { "deck/card@1": entry("deck/card", 1, nested(200, frame("Leaf"), "x")) }],
  ["children 100,000 deep", { "deck/card@1": entry("deck/card", 1, nested(100_000, frame("Leaf"), "children")) }],
  [
    "5,001 layers",
    {
      "deck/card@1": entry(
        "deck/card",
        1,
        frame("Card", { children: Array.from({ length: 5001 }, (_, at) => frame(`L${String(at)}`)) }),
      ),
    },
  ],
  [
    "a pattern that backtracks",
    {
      "deck/card@1": entry("deck/card", 1, frame("Card"), {
        t: { type: "text", default: "aaaaaaaaaaaaaaaaaaaaaaaa", pattern: "(a+)+b" },
      }),
    },
  ],
  [
    "a slot named __proto__",
    {
      "deck/card@1": JSON.parse(
        '{"definition":"deck/card","kind":"block","v":1,"props":{"__proto__":{"type":"text","default":""}},"root":{"type":"frame","name":"Card"}}',
      ),
    },
  ],
  ["an entry over 65,536 bytes", { "deck/card@1": big(70_000, "deck/card") }],
  [
    "eight entries of 65,000 bytes, over 500 kB",
    Object.fromEntries(
      Array.from({ length: 8 }, (_, at) => [`deck/b${String(at)}@1`, big(64_000, `deck/b${String(at)}`)]),
    ),
  ],
  [
    "65 entries",
    Object.fromEntries(
      Array.from({ length: 65 }, (_, at) => [`deck/e${String(at)}@1`, entry(`deck/e${String(at)}`, 1, frame("Card"))]),
    ),
  ],
  ["a name with a capital", { "deck/Card@1": entry("deck/Card", 1, frame("Card")) }],
  ["a name with a slash", { "deck/a/b@1": entry("deck/a/b", 1, frame("Card")) }],
  ["a name with a dot", { "deck/a.b@1": entry("deck/a.b", 1, frame("Card")) }],
  ["a name __proto__", { "deck/__proto__@1": entry("deck/__proto__", 1, frame("Card")) }],
  ["a Cyrillic name", { "deck/карта@1": entry("deck/карта", 1, frame("Card")) }],
  ["a look-alike a in card", { "deck/cаrd@1": entry("deck/cаrd", 1, frame("Card")) }],
  ["a full-width name", { "deck/ｃard@1": entry("deck/ｃard", 1, frame("Card")) }],
  ["an entry whose key and version differ", { "deck/card@2": entry("deck/card", 1, frame("Card")) }],
  ["a version of 0", { "deck/card@0": entry("deck/card", 0, frame("Card")) }],
  ["a key outside deck/", { "statement@1": entry("statement", 1, frame("Card")) }],
]

it.each(hostile)("refuses %s from an outside writer and stores nothing", (_, values) => {
  const before = JSON.stringify(doom.foldToJson(grown.doom))
  const answer = landing(grown.doom, values)
  expect(answer).toHaveProperty("refused")
  expect(JSON.stringify(doom.foldToJson(grown.doom))).toBe(before)
})

it("takes 64 entries at the bytes a deck allows in all, and refuses one more", () => {
  const each = Math.floor(doom.definitionLimits.total / 64) - 200
  const values = Object.fromEntries(
    Array.from({ length: 64 }, (_, at) => [`deck/b${String(at)}@1`, big(each - 120, `deck/b${String(at)}`)]),
  )
  const held = landing(grown.doom, values)
  if (!("landed" in held)) throw new Error(String(held.refused))
  const more = landing(held.landed!, { "deck/one@1": entry("deck/one", 1, frame("Card")) })
  expect(Object.keys(doom.propOf(doom.deckNode(held.landed!), "definitions") ?? {}).length).toBe(64)
  expect(more).toEqual({ refused: "land limit" })
})

it("refuses a save under a name an agent could mistake, with words that say how to name it", async () => {
  const by = agent({ w: 1920, h: 1080 })
  const { deck: id } = await by.made()
  for (const name of ["Feature Card", "a/b", "a.b", "__proto__", "карта", "cаrd", "", "x".repeat(64)]) {
    const answer = await by.execute(
      `define({ name: ${JSON.stringify(name)}, target: insert({ parent: get().slides[0], kind: "text", text: "Hi" }) })`,
      id,
    )
    expect(answer.ok, name).toBe(false)
    expect(answer.fields.note, name).toContain("lower-case letters, digits and dashes")
  }
})

it("refuses before storing a definition whose list default runs past a row once drawn, and a shape root", () => {
  const items = Array.from({ length: 4_999 }, (_, at) => `Item number ${String(at)} with words`)
  const listed = entry(
    "deck/long",
    1,
    frame("Long", {
      children: [
        {
          $repeat: "items",
          key: ".",
          node: {
            type: "shape",
            name: { $format: "Item {n}" },
            props: {
              text: { chars: { $item: true }, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" },
            },
          },
        },
      ],
    }),
    {
      items: { type: "list", of: { type: "text", default: "" }, default: items, most: 5_000 },
    },
  )
  expect(landing(grown.doom, { "deck/long@1": listed })).toHaveProperty("refused")
  const shapeRoot = entry("deck/dot@1".slice(0, 8), 1, { type: "shape", name: "Dot" })
  expect(landing(grown.doom, { "deck/dot@1": { ...shapeRoot, definition: "deck/dot" } })).toHaveProperty("refused")
})
