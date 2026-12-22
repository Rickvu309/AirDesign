import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, rebuildOf } from "./catalog/index.js"
import { lineProblems } from "./line-problems.js"
import { problemRules } from "./problem-rules.js"
import { styles } from "./variables/index.js"
import { eventDrivenPoster } from "./blocks/explain/event-driven/testing/poster-sample.js"
import { observabilityPoster } from "./testing/observability-poster-sample.js"
import { formats } from "./variables/index.js"
import { notedDraw } from "./testing/noted-draw.js"

const [wide, standard] = formats
const measure = doom.measureWith({})
type Part = { readonly name: string; readonly layer: string; readonly type: string; readonly lane?: string }
type Link = { readonly from: string; readonly to: string; readonly says: string; readonly over: string }
type Sample = { readonly elements: readonly Part[]; readonly links: readonly Link[] }

const posters = [
  ["event-driven", eventDrivenPoster],
  ["observability-pipeline", observabilityPoster],
] as const

function laid(name: string, props: Readonly<Record<string, unknown>>, theme = styles[0]!.theme, size = wide!.size) {
  const deck = { theme, size }
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, props, deck)] }] })
  const slide = grown.slides[0]!
  return { grown, slide, layers: doom.resolveSlide(grown.doom, slide, measure) }
}

const formOf = ({ grown, slide }: ReturnType<typeof laid>) =>
  doom.propOf(doom.childrenOf(grown.doom, slide)[0]!, "origin")?.form

const sizesOf = (layer: doom.Resolved): readonly number[] => [
  ...(layer.text?.lines.flatMap((line) => line.runs.map((run) => run.size)) ?? []),
  ...layer.children.flatMap(sizesOf),
]

describe.each(posters)("%s poster", (name, sample) => {
  for (const { id, theme } of styles)
    it(`draws the poster sample in ${id} with no layout, line or crossing problem and no text under 24 px`, () => {
      const drawn = laid(name, sample, theme)
      expect(formOf(drawn)).toBe("poster")
      expect(doom.slideLayoutProblems(drawn.grown.doom, drawn.slide, drawn.layers, measure, problemRules)).toEqual([])
      expect(lineProblems(drawn.grown.doom, drawn.layers, "slide")).toEqual([])
      expect(Math.min(...drawn.layers.flatMap(sizesOf))).toBeGreaterThanOrEqual(24)
    })

  it("keeps the slide for the default sample and picks the poster in auto beyond the slide caps", () => {
    expect(formOf(laid(name, {}))).toBeUndefined()
    expect(formOf(laid(name, { ...sample, size: "auto" }))).toBe("poster")
    const small = notedDraw(name, { ...sample, size: "slide" })
    expect(small.notes).toContainEqual({
      field: "elements",
      code: "block-count",
      note: expect.stringContaining("Use size auto or poster"),
    })
    expect(small.refused).toMatch(/^elements: .*need \d+ px more height/)
  })

  it("rebuilds in another style exactly as a fresh placement draws it", () => {
    const [first, second] = styles
    const deck = { theme: second!.theme, size: wide!.size }
    const was = block(name, sample, { theme: first!.theme, size: wide!.size })
    const { origin } = was.props as { readonly origin: Parameters<typeof rebuildOf>[0] }
    const paint = (tree: ReturnType<typeof block>) => {
      const grown = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
      const strip = (layer: doom.Resolved): unknown => ({
        ...layer,
        id: undefined,
        children: layer.children.map(strip),
      })
      return JSON.stringify(doom.resolveSlide(grown.doom, grown.slides[0]!, measure).map(strip))
    }
    expect(paint(rebuildOf(origin, {}, { ...deck, room: {} }).next)).toBe(paint(block(name, sample, deck)))
  })

  it("refuses the poster on a 4:3 slide", () => {
    expect(() => block(name, sample, { theme: styles[0]!.theme, size: standard!.size })).toThrow(
      /poster needs a wide slide/,
    )
  })

  it("refuses a system taller than the poster and says to split it", () => {
    const { elements, links } = sample as Sample
    const crowded = elements.find(({ layer }) => elements.filter((part) => part.layer === layer).length === 3)!
    const extra = { ...crowded, name: "Extra part" }
    const copies = links.flatMap((link) => [
      ...(link.from === crowded.name ? [{ ...link, from: extra.name }] : []),
      ...(link.to === crowded.name ? [{ ...link, to: extra.name }] : []),
    ])
    expect(() =>
      block(
        name,
        { ...sample, elements: [...elements, extra], links: [...links, ...copies] },
        { theme: styles[0]!.theme, size: wide!.size },
      ),
    ).toThrow(/To fit it, split it by/)
  })
})

describe("event-driven", () => {
  const sample = eventDrivenPoster as Sample & Readonly<Record<string, unknown>>

  it("notes a flow without named subscriptions and names queue-workers and hub-and-spoke", () => {
    const elements = sample.elements.map((part) => (part.type === "Subscription" ? { ...part, type: "Queue" } : part))
    const drawn = notedDraw("event-driven", { ...sample, elements })
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({
      field: "elements",
      code: "block-form",
      note: expect.stringMatching(/type Subscription.*use queue-workers.*hub-and-spoke/),
    })
  })

  it("asks for the event types a topic carries apart from its name", () => {
    const elements = sample.elements.map((part) => (part.type === "Topic" ? { ...part, does: part.name } : part))
    const drawn = notedDraw("event-driven", { ...sample, elements })
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toContainEqual({
      field: "elements",
      code: "block-form",
      note: expect.stringMatching(/"orders" does not list the event types/),
    })
  })

  it("asks for a fan-out to two independent consumers", () => {
    const one = ["Checkout", "orders", "shipping-feed", "Shipping"]
    const elements = sample.elements.filter((part) => one.includes(part.name))
    const links = sample.links.filter(({ from, to }) => one.includes(from) && one.includes(to))
    const extra = {
      name: "audit-sub",
      layer: "Subscriptions",
      type: "Subscription",
      technology: "",
      does: "Keeps 7 days",
    }
    const copy = { from: "orders", to: "audit-sub", says: "Order events", over: "copy" }
    const loose = notedDraw("event-driven", {
      ...sample,
      elements: [...elements, extra],
      links: [...links, copy],
    })
    expect(loose).toMatchObject({ refused: undefined, problems: [] })
    expect(loose.notes).toContainEqual(
      expect.objectContaining({ field: "links", note: expect.stringContaining('"audit-sub" delivers to nothing') }),
    )
    const shared = notedDraw("event-driven", {
      ...sample,
      elements: [...elements, extra, { ...elements.at(-1)!, name: "Audit" }],
      links: [...links, copy, { from: "audit-sub", to: "Shipping", says: "Order events", over: "pull" }],
    })
    expect(shared).toMatchObject({ refused: undefined, problems: [] })
    expect(shared.notes).toContainEqual({
      field: "links",
      code: "block-form",
      note: expect.stringContaining("two subscriptions to two independent consumers"),
    })
  })
})

describe("observability-pipeline", () => {
  const sample = observabilityPoster as Sample & Readonly<Record<string, unknown>>
  const noteOf = (changed: object) => {
    const drawn = notedDraw("observability-pipeline", { ...sample, ...changed })
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toHaveLength(1)
    return drawn.notes[0]!.note
  }

  it("notes a chain without the three signal lanes and names data-pipeline", () => {
    const elements = sample.elements.map((part) => (part.lane === "Traces" ? { ...part, lane: "Metrics" } : part))
    expect(noteOf({ elements })).toMatch(
      /lane named Traces.*For one undifferentiated collection-and-storage chain, use data-pipeline/,
    )
  })

  it("asks for a dashboard linked from the backend it reads", () => {
    const elements = sample.elements.map((part) => (part.type === "Dashboard" ? { ...part, type: "Report" } : part))
    expect(noteOf({ elements })).toMatch(/Add a dashboard/)
  })

  it("asks for an alert rule that names its destination", () => {
    const elements = sample.elements.map((part) => (part.type === "Alert rule" ? { ...part, does: "" } : part))
    const links = sample.links.filter(({ from }) => from !== "Grafana")
    expect(noteOf({ elements, links })).toMatch(/name the destination it notifies/)
  })

  it("draws names only on a 4:3 slide, with no brackets and no detail lines", () => {
    const drawn = laid("observability-pipeline", {}, styles[0]!.theme, standard!.size)
    const chars = [...drawn.grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars ?? "")
    expect(chars.some((text) => text.includes("Prometheus"))).toBe(true)
    expect(chars.some((text) => text.includes("Keeps 15 days") || text.includes("["))).toBe(false)
  })
})
