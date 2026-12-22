import { type Intent, propOf } from "@airdesign/doom"
import { agentReadFixture } from "@airdesign/doom/testing"
import fc from "fast-check"
import { expect, it } from "vitest"

import { readForAgent } from "./agent-read.js"

const { build, ids, richDeck } = agentReadFixture
const opening = "As they say:\n"
const chars = "to be or not to be\nor to do"

const look = fc.record(
  {
    color: fc.constantFrom("accent1", "accent2+40", "text2-20"),
    size: fc.constantFrom(20, 48.5, 160),
    font: fc.constantFrom("Lora", "Fraunces"),
    weight: fc.constantFrom("Light", "Regular", "Black"),
    letterSpacing: fc.constantFrom(-2, 4),
    case: fc.constantFrom("upper", "title"),
    align: fc.constantFrom("center", "right"),
  },
  { requiredKeys: [] },
)
const range = fc
  .tuple(fc.nat(chars.length - 1), fc.integer({ min: 1, max: 9 }), look)
  .map(([from, length, each]) => ({ from, find: chars.slice(from, from + length), ...each }))

function placed({ from, find, ...rest }: { readonly from: number; readonly find: string }) {
  const all = `${opening}${chars}`
  let nth = 1
  for (let at = all.indexOf(find); at < from + opening.length; at = all.indexOf(find, at + 1)) nth += 1
  return { find, nth, ...rest }
}

const change = (value: Record<string, unknown>) => ({ op: "update", target: ids.caption, ...value }) as Intent
const lineOf = (deck: ReturnType<typeof build>) =>
  readForAgent(deck, [ids.slide])
    .split("\n")
    .find((line) => line.includes(ids.caption))!
const textOf = (deck: ReturnType<typeof build>) => propOf(deck.nodes.get(ids.caption)!, "text")

it("makes the same text again from the ranges it reads", () => {
  const plain = build(richDeck(), change({ text: `${opening}${chars}` }))
  fc.assert(
    fc.property(fc.array(range, { minLength: 1, maxLength: 4 }), (ranges) => {
      const styled = build(plain, change({ ranges: ranges.map(placed) }))
      const [, found] = /ranges=(\[.*?\]) (?:alignV|text)=/u.exec(lineOf(styled)) ?? []
      expect(found !== undefined).toBe(ranges.some((each) => Object.keys(each).length > 2))
      const again = found === undefined ? plain : build(plain, change({ ranges: JSON.parse(found) as unknown }))
      expect(textOf(again)?.spans).toEqual(textOf(styled)?.spans)
      expect(textOf(again)?.paras).toEqual(textOf(styled)?.paras)
    }),
    { numRuns: 200 },
  )
})
