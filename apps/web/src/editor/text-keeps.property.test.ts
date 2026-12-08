import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { textWithWeight } from "./design-text-values"
import { baseOf, insertSlice, linkWords, sliceText, toggleMark, toggledList, type Look, type Mark } from "./text/index"

const look: fc.Arbitrary<Look> = fc.record(
  {
    bold: fc.boolean(),
    italic: fc.boolean(),
    underline: fc.boolean(),
    strike: fc.boolean(),
    size: fc.constantFrom(1200, 2400),
    link: fc.constantFrom("https://a.example/q4", "mailto:hi@a.example"),
    color: fc.constantFrom({ var: "accent1" }, { var: "text" }),
  },
  { requiredKeys: [] },
) as fc.Arbitrary<Look>

const para: fc.Arbitrary<doom.Para> = fc.record(
  {
    align: fc.constantFrom("left", "center", "right"),
    list: fc.constantFrom("bullet", "number"),
    startAt: fc.integer({ min: 1, max: 9 }),
  },
  { requiredKeys: [] },
) as fc.Arbitrary<doom.Para>

const text: fc.Arbitrary<doom.Text> = fc
  .array(fc.record({ chars: fc.stringMatching(/^[ab \n]{1,6}$/), look }), { minLength: 1, maxLength: 6 })
  .chain((runs) => {
    const chars = runs.map((run) => run.chars).join("")
    let end = 0
    const spans = runs.map((run) => ({ ...run.look, end: (end += run.chars.length) }))
    const lines = chars.split("\n").length
    return fc
      .array(para, { minLength: lines, maxLength: lines })
      .map((paras): doom.Text => ({ chars, spans, paras, style: "body", resize: "fixed", alignV: "top" }))
  })

const withRange = text.chain((shown) =>
  fc
    .tuple(fc.nat(shown.chars.length), fc.nat(shown.chars.length))
    .map(([one, two]) => ({ text: shown, from: Math.min(one, two), to: Math.max(one, two) })),
)

function looks(shown: doom.Text): readonly Record<string, unknown>[] {
  let start = 0
  const spans = shown.spans.length === 0 ? [{ end: shown.chars.length }] : shown.spans
  return spans.flatMap(({ end, ...rest }) => {
    const run = Array.from({ length: end - start }, () => rest)
    start = end
    return run
  })
}

const without = (each: Record<string, unknown>, keys: readonly string[]) =>
  Object.fromEntries(Object.entries(each).filter(([key]) => !keys.includes(key)))

function keepsOutside(before: doom.Text, after: doom.Text, from: number, to: number, changed: readonly string[]) {
  expect(after.chars).toBe(before.chars)
  const was = looks(before)
  const now = looks(after)
  expect(now).toHaveLength(was.length)
  now.forEach((each, at) => {
    if (at < from || at >= to) expect(each).toEqual(was[at])
    else expect(without(each, changed)).toEqual(without(was[at]!, changed))
  })
}

const base = baseOf({ chars: "", spans: [], paras: [{}], style: "body", resize: "fixed", alignV: "top" }, testTheme)

it("a mark, a link or a weight changes only its own key inside the range and nothing outside it", () => {
  fc.assert(
    fc.property(
      withRange,
      fc.constantFrom<Mark>("bold", "italic", "underline", "strike"),
      fc.constantFrom("https://b.example", null),
      fc.record({ weight: fc.constantFrom(400, 600, 700), italic: fc.boolean() }),
      ({ text: before, from, to }, mark, link, picked) => {
        const marked = toggleMark(before, from, to, mark, base)
        keepsOutside(before, marked, from, to, [mark])
        expect(marked.paras).toEqual(before.paras)
        const linked = linkWords(before, from, to, link)
        keepsOutside(before, linked, from, to, ["link"])
        expect(linked.paras).toEqual(before.paras)
        const weighted = textWithWeight(before, testTheme, picked)
        keepsOutside(before, weighted, 0, before.chars.length, ["bold", "italic", "font"])
        expect(weighted.paras).toEqual(before.paras)
      },
    ),
    { numRuns: 300 },
  )
})

it("copying words and pasting them over themselves keeps every word, look, link and paragraph", () => {
  fc.assert(
    fc.property(withRange, ({ text: before, from, to }) => {
      const pasted = insertSlice(before, from, to, sliceText(before, from, to))
      expect(pasted.chars).toBe(before.chars)
      expect(looks(pasted)).toEqual(looks(before))
      expect(pasted.paras).toEqual(before.paras)
    }),
    { numRuns: 300 },
  )
})

it("a list toggle changes only the list keys of the paragraphs it touches", () => {
  fc.assert(
    fc.property(
      withRange,
      fc.constantFrom<"bullet" | "number">("bullet", "number"),
      ({ text: before, from, to }, kind) => {
        const listed = toggledList(before, from, to, kind)
        expect(listed.chars).toBe(before.chars)
        expect(listed.spans).toEqual(before.spans)
        const first = before.chars.slice(0, from).split("\n").length - 1
        const last = before.chars.slice(0, to).split("\n").length - 1
        listed.paras.forEach((each, at) => {
          const was = before.paras[at]!
          if (at < first || at > last) expect(each).toEqual(was)
          else {
            expect(without(each, ["list", "level", "startAt"])).toEqual(without(was, ["list", "level", "startAt"]))
            if (each.list !== kind) expect(each.startAt).toBeUndefined()
          }
        })
      },
    ),
    { numRuns: 300 },
  )
})
