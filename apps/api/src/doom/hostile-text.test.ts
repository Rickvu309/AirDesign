import { loadFontLayout } from "@airdesign/fonts"
import { blocks } from "@airdesign/taste"
import { beforeAll, expect, it } from "vitest"

import { corpus, findingKinds, slideFindings } from "./testing/findings-corpus.js"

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

const made = ([before, unit, after]: readonly [string, string, string], size = most) =>
  `${JSON.stringify(before)} + ${JSON.stringify(unit)}.repeat(${String(Math.floor((size - bytes(before + after)) / bytes(unit)))}) + ${JSON.stringify(after)}`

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
const planted = (texts: readonly (readonly [string, string, string])[]) =>
  texts.map((shape) => `text(first, "body", ${made(shape)}, across(200, 100))`).join("\n")

it.for(findingKinds())(
  "answers the faulty slide for %s with every hostile text beside it within the bound",
  { timeout: 300_000 },
  async (kind) => {
    const slide = slides.find(({ finds }) => finds?.includes(kind))
    expect(slide, `finding ${kind} has no faulty slide in the corpus`).toBeDefined()
    const heavy = await timed(() => slideFindings(`${slide!.script}\n${planted(shapes)}`))
    expect(heavy.result).not.toHaveProperty("refused")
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

it.for([
  ["a digit run", `"1".repeat(600) + " x"`],
  ["spaced digits", `"1 ".repeat(300) + "x"`],
])(
  "reads %s on a slide light enough to check, beside a chart, within the bound",
  { timeout: 300_000 },
  async ([, words]) => {
    const script = `block(first, "line", {}, { w: 1100 })\ntext(first, "caption", ${words}, { x: left, y: 300, w: 1600, h: 200 })`
    const read = await timed(() => slideFindings(script))
    expect(read.result).not.toHaveProperty("refused")
    expect(read.ms).toBeLessThan(bound)
  },
)
