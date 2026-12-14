import { describe, expect, it } from "vitest"

import { block, blockDefinitions } from "./catalog/index.js"
import { nearFit } from "./families/kit/index.js"
import { nearMissHeight } from "./families/kit/testing.js"
import { formats, style } from "./index.js"

type Entry = Record<string, unknown> & { does: string }
type Props = Record<string, unknown>

const theme = style("neutral")!.theme
const { size } = formats[0]!

const defaults = (name: string): Props =>
  structuredClone(
    Object.fromEntries(
      Object.entries(blockDefinitions.get(name)!.props).map(([key, { default: value }]) => [key, value]),
    ),
  )

const words = "with retries and a written audit trail".split(" ")

function grown(name: string, count: number): Props {
  const props = defaults(name)
  const list = (props.steps ?? props.elements) as Entry[]
  list.forEach((entry, at) => {
    if (at < count) entry.does = `${entry.does} ${words.slice(0, 1 + (count % 7)).join(" ")}`
  })
  return props
}

function said(name: string, props: Props, format = size): string | undefined {
  try {
    block(name, props, { theme, size: format })
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

describe("a near-miss fit", () => {
  it("counts an overflow of 6% or less as a near miss", () => {
    expect(nearMissHeight("the words in a need 707 px of height and it holds 680 px")).toBe(true)
    expect(nearMissHeight("this needs 721 px of height and a slide's body holds 680 px")).toBe(false)
    expect(nearMissHeight("a segment crowds its own label")).toBe(false)
  })

  it("takes the loosest spacing that fits and nothing on a far miss", () => {
    const tried: number[] = []
    const loosest = nearFit("the words in a need 700 px of height and it holds 680 px", (by) => {
      tried.push(by)
      return by <= 0.5 ? by : undefined
    })
    expect(loosest).toBe(0.4)
    expect(tried).toEqual([0, 0.8, 0.6, 0.4])
    expect(nearFit("the words in a need 760 px of height and it holds 680 px", () => 1)).toBeUndefined()
  })

  it("draws once when even the tightest spacing does not fit", () => {
    const tried: number[] = []
    const none = nearFit("the words in a need 700 px of height and it holds 680 px", (by) => {
      tried.push(by)
      return undefined
    })
    expect(none).toBeUndefined()
    expect(tried).toEqual([0])
  })

  it("tightens zone gaps under a title on a 4:3 slide: a near miss draws, a far miss refuses with the cut", () => {
    const narrow = formats[1]!.size
    expect(said("service-mesh", grown("service-mesh", 2), narrow)).toBeUndefined()
    const far = grown("service-mesh", 3)
    expect(said("service-mesh", far, narrow)).toBe(
      'service-mesh: at 1248 px wide the words in "Service mesh" need 788 px of height and it holds 680 px. Over by 108 px. Use shorter text or fewer items. Use shorter link labels or split it by call.',
    )
    expect(said("service-mesh", { ...far, title: "", security: "" }, narrow)).toBeUndefined()
  })

  it("tightens step route gaps on a 4:3 slide: a near miss draws, a far miss refuses", () => {
    const narrow = formats[1]!.size
    expect(said("dynamic-view", grown("dynamic-view", 4), narrow)).toBeUndefined()
    const far = grown("dynamic-view", 5)
    expect(said("dynamic-view", far, narrow)).toBe(
      'dynamic-view: at 1248 px wide the words in "Numbered topology" need 738 px of height and it holds 680 px. Use shorter text or fewer items. Shorten step labels or split the view by scenario.',
    )
    const parts = (far.parts as Entry[]).map((entry) => ({ ...entry, icon: "", does: "" }))
    expect(said("dynamic-view", { ...far, parts }, narrow)).toBeUndefined()
  })

  it("tightens C4 row gaps: a near miss draws, 11% over refuses as before", () => {
    expect(said("component-view", grown("component-view", 1))).toBeUndefined()
    const long = defaults("container-view")
    const told = Array.from({ length: 3 }, () => words.join(" ")).join(" ")
    for (const entry of long.elements as Entry[]) entry.does = `${entry.does} ${told}`
    expect(said("container-view", long)).toMatch(
      /^container-view: at 1664 px wide this needs \d+ px of height and a slide's body holds 680 px\./u,
    )
  })
})
