import { loadFontLayout } from "@airdesign/fonts"
import { blocks } from "@airdesign/taste"
import { limits } from "@airdesign/doom"
import { beforeAll, expect, it } from "vitest"

import { layoutChecked } from "@airdesign/agent/testing/evals"

import { corpus, findingKinds, slideFindings } from "./testing/findings-corpus.js"
import { printPlainly } from "../platform/testing/plain-prints.js"

printPlainly()

const most = 7_900
const bytes = (chars: string) => new TextEncoder().encode(chars).length

const shapes: readonly (readonly [string, string, string])[] = [
  ["", "[TBD ", ""],
  ["[", "TBD ", ""],
  ["a", " ", "b"],
  ["", "\n", "x"],
  ["", "\t\u00a0", ""],
  ["", "1.", ""],
  ["", "1,", ""],
  ["", "1", " x"],
  ["", " \u00b7  \u2014 ", ""],
  ["", "to be confirmed your logo ", ""],
  ["", "your logo here\n", "is "],
  ["// ", "TODO: ", ""],
  ["$", "X", "a"],
  ["", "[([", ""],
  ["", "1.1.1 ", " \u00b7 x"],
  ["", "Doanh thu t\u0103ng m\u1ea1nh ", ""],
]

const repeats = ([before, unit, after]: readonly [string, string, string], size: number) => {
  const fits = Math.floor((size - bytes(before + after)) / bytes(unit))
  return unit.includes("\n") ? Math.min(fits, limits.paragraphs - 1) : fits
}

const made = ([before, unit, after]: readonly [string, string, string], size = most) =>
  `${JSON.stringify(before)} + ${JSON.stringify(unit)}.repeat(${String(repeats([before, unit, after], size))}) + ${JSON.stringify(after)}`

const bound = 2_000

const timed = async <T>(work: () => Promise<T>) => {
  const before = process.threadCpuUsage()
  const result = await work()
  const { user, system } = process.threadCpuUsage(before)
  return { result, ms: (user + system) / 1000 }
}

beforeAll(async () => {
  await loadFontLayout()
})

const slides = corpus()
const read = layoutChecked.chars - 4_000
const planted = (texts: readonly (readonly [string, string, string])[], size: number, at: string) =>
  texts.map((shape) => `text(first, "body", ${made(shape, size)}, ${at})`).join("\n")
const placeFor = (kind: string) =>
  kind === "empty-band" ? "across(0, 100)" : kind === "drawing-small" ? "across(400, 100)" : "across(200, 100)"

it.for(
  findingKinds().flatMap((kind, at) => [
    { kind, texts: shapes, size: Math.floor(read / shapes.length) },
    { kind, texts: [shapes[at % shapes.length]!, shapes[(at + 1) % shapes.length]!], size: most },
  ]),
)(
  "reads the faulty slide for $kind with $texts.length hostile texts of $size bytes beside it within the bound",
  { timeout: 300_000 },
  async ({ kind, texts, size }) => {
    const slide = slides.find(({ finds }) => finds?.includes(kind))
    expect(slide, `finding ${kind} has no faulty slide in the corpus`).toBeDefined()
    const heavy = await timed(() =>
      slideFindings(
        `${slide!.script}\n${planted(texts, size, placeFor(kind))}`,
        "consulting",
        slide!.then,
        slide!.page,
      ),
    )
    expect(heavy.result).not.toHaveProperty("refused")
    expect(heavy.result, `the reader for ${kind} never ran`).toHaveProperty("kinds", expect.arrayContaining([kind]))
    expect(heavy.ms).toBeLessThan(bound)
  },
)

it.for(shapes)(
  "reads a slide whose title claims a figure in hostile words %j beside the chart it claims it of, within the bound",
  { timeout: 300_000 },
  async (shape) => {
    const slide = slides.find(({ finds }) => finds?.includes("title-number"))!
    const claimed = /title\(s, "[^"]*"\)/u
    expect(slide.script).toMatch(claimed)
    const words = `"Spend rose 38% " + ${made(shape, most - 16)}`
    const heavy = await timed(() =>
      slideFindings(slide.script.replace(claimed, `title(s, ${words})`), "consulting", slide.then, slide.page),
    )
    expect(heavy.ms).toBeLessThan(bound)
  },
)

const strings = (value: unknown): number =>
  typeof value === "string"
    ? 1
    : Array.isArray(value)
      ? value.reduce<number>((sum, each) => sum + strings(each), 0)
      : value !== null && typeof value === "object"
        ? Object.values(value).reduce<number>((sum, each) => sum + strings(each), 0)
        : 0

const spot = "\u0000words\u0000"
const leaves = (value: unknown): unknown =>
  typeof value === "string"
    ? spot
    : Array.isArray(value)
      ? value.map(leaves)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, leaves(each)]))
        : value

it.for(blocks().map(({ name, props }, at) => ({ name, props, at })))(
  "builds or refuses $name with hostile words in every string within the bound",
  { timeout: 300_000 },
  async ({ name, props, at }) => {
    const given = Object.fromEntries(Object.entries(props).map(([key, { default: value }]) => [key, value]))
    const size = Math.min(most, Math.floor(60_000 / Math.max(1, strings(given))))
    const fields = JSON.stringify(leaves(given)).replaceAll(JSON.stringify(spot), "w")
    const script = `const w = ${made(shapes[at % shapes.length]!, size)}\ninsert({ kind: "block", block: "${name}", parent: first, ...${fields} })`
    const { ms } = await timed(() => slideFindings(script))
    expect(ms).toBeLessThan(bound)
  },
)
