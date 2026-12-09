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

function said(name: string, props: Props): string | undefined {
  try {
    block(name, props, { theme, size })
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
    expect(tried).toEqual([0.8, 0.6, 0.4])
    expect(nearFit("the words in a need 760 px of height and it holds 680 px", () => 1)).toBeUndefined()
  })

  it("tightens zone gaps under a title: 4% over draws, 13% over refuses with the same cut as before", () => {
    expect(said("service-mesh", grown("service-mesh", 3))).toBeUndefined()
    const far = grown("service-mesh", 4)
    expect(said("service-mesh", far)).toBe(
      'service-mesh: at 1680 px wide the words in "Service mesh" need 770 px of height and it holds 680 px. Over by 90 px. Cheapest cut that fits: set title to "" when the slide\'s own title states the finding, and leave icon empty on elements. Use shorter text or fewer items. Use shorter link labels or split it by call.',
    )
    const elements = (far.elements as Entry[]).map((entry) => ({ ...entry, icon: "" }))
    expect(said("service-mesh", { ...far, title: "", elements })).toBeUndefined()
  })

  it("tightens step route gaps: 4% over draws, 8.5% over refuses with the same cut as before", () => {
    expect(said("dynamic-view", grown("dynamic-view", 4))).toBeUndefined()
    const far = grown("dynamic-view", 5)
    expect(said("dynamic-view", far)).toBe(
      'dynamic-view: at 1680 px wide the words in "Numbered topology" need 738 px of height and it holds 680 px. Over by 58 px. Cheapest cut that fits: leave does empty on Customer, Banking web, Ledger, Go profiles, Accounts API, and leave icon empty on parts. Use shorter text or fewer items. Shorten step labels or split the view by scenario.',
    )
    const parts = (far.parts as Entry[]).map((entry) => ({ ...entry, icon: "", does: "" }))
    expect(said("dynamic-view", { ...far, parts })).toBeUndefined()
  })

  it("tightens C4 row gaps: a near miss draws, 11% over refuses as before", () => {
    expect(said("component-view", grown("component-view", 1))).toBeUndefined()
    expect(said("container-view", grown("container-view", 8))).toBe(
      "container-view: at 1664 px wide this needs 756 px of height and a slide's body holds 680 px. Over by 76 px. Cheapest cut that fits: cut does to two words or fewer on Ranger app, Closure service, Closure store, Alert worker, Ranger, Dispatcher. Use shorter text or fewer items. Split a large system into named subsystem views.",
    )
  })
})
