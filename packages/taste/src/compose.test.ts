import { describe, expect, it } from "vitest"

import { chooseLayout, composition, type Composed, type Place, type SlideSpec } from "./compose.js"
import { style } from "./styles.js"
import { formats } from "./variables.js"

const deck = { theme: style("consulting")!.theme, size: formats[0]!.size }
const lineHeight = 1.2

const measure = (text: string, textStyle: string, width: number, size?: number) => {
  const px = size ?? deck.theme.textStyles[textStyle as keyof typeof deck.theme.textStyles].size
  const perLine = Math.max(1, Math.floor(width / (px * 0.5)))
  const lines = text.split("\n").reduce((sum, paragraph) => {
    let count = 1
    let used = 0
    for (const word of paragraph.split(" ")) {
      if (used > 0 && used + 1 + word.length > perLine) {
        count += 1
        used = word.length
      } else used += (used > 0 ? 1 : 0) + word.length
    }
    return sum + count
  }, 0)
  return Math.ceil(lines * px * lineHeight)
}

const first = { index: 0, sections: 0 }
const later = { index: 3, sections: 0 }
const made = (spec: SlideSpec, pace = later): Composed => {
  const result = composition(spec, deck, measure, pace)
  if ("note" in result) throw new Error(result.note)
  return result
}
const titleOf = (composed: Composed) =>
  composed.places.find(
    (place): place is Extract<Place, { kind: "text" }> => place.kind === "text" && place.title === true,
  )!
const bottom = (place: Place) => place.box.y + place.box.h

describe("compose picks a layout from the content", () => {
  it("opens with a cover, states with a statement, and gives figures, points and exhibits their own layouts", () => {
    expect(chooseLayout({ title: "Pocket is ready to launch" }, first)).toBe("cover")
    expect(chooseLayout({ title: "Approve the budget today" }, later)).toBe("statement")
    expect(chooseLayout({ title: "Three numbers", figures: [{ value: "38%", label: "save elsewhere" }] }, later)).toBe(
      "figures",
    )
    expect(chooseLayout({ title: "Three moves", points: [{ heading: "A" }, { heading: "B" }] }, later)).toBe("columns")
    expect(chooseLayout({ title: "Spend by channel", exhibit: { block: "bar" } }, later)).toBe("exhibit")
    expect(chooseLayout({ title: "Spend by channel", exhibit: { block: "bar" }, text: "Why" }, later)).toBe("split")
    expect(chooseLayout({ title: "Spend by channel", exhibit: { block: "bar" }, layout: "rail" }, later)).toBe("rail")
  })

  it("follows a split with a rail when the title is short, so neighbours do not repeat", () => {
    const spec = { title: "Paid social leads spend", exhibit: { block: "bar" }, text: "Why" }
    expect(chooseLayout(spec, { ...later, previous: "split" })).toBe("rail")
    expect(
      chooseLayout(
        { ...spec, title: "Paid social and out-of-home take most of a budget whose lines do not add up" },
        { ...later, previous: "split" },
      ),
    ).toBe("split")
  })
})

describe("compose places every word inside the body", () => {
  it("sets a short statement at a poster size and keeps every place above the source line", () => {
    const statement = made({ kicker: "The ask", title: "Approve the budget" })
    expect(titleOf(statement).look.size).toBe(deck.theme.textStyles.display.size * 2)
    for (const place of statement.places) expect(bottom(place)).toBeLessThanOrEqual(990)
  })

  it("balances a two-line title by narrowing its box without adding a line", () => {
    const title = "Paid social and out-of-home take 39% of a budget that adds to £1.90M"
    const exhibit = made({
      title,
      exhibit: {
        block: "bar",
        rows: [
          ["Paid social", 420],
          ["Other", 300],
        ],
        focus: "Paid social",
      },
    })
    const box = titleOf(exhibit).box
    expect(box.w).toBeLessThan(1680)
    expect(measure(title, "title", box.w)).toBe(measure(title, "title", 1680))
  })

  it("steps figures down the poster scale until every value sits on one line", () => {
    const figures = made({
      title: "Four numbers",
      figures: [
        { value: "$14.2M", label: "bookings" },
        { value: "10,000h", label: "fleet hours" },
        { value: "97.1%", label: "uptime" },
        { value: "2/week", label: "releases" },
      ],
    })
    const values = figures.places.filter(
      (place): place is Extract<Place, { kind: "text" }> =>
        place.kind === "text" && place.look.textStyle === "bigNumber",
    )
    for (const value of values)
      expect(measure(value.text, "bigNumber", value.box.w, value.look.size)).toBeLessThanOrEqual(
        Math.ceil(value.look.size! * 1.3),
      )
  })

  it("refuses a slide whose words run past the body and says what to cut", () => {
    const long = Array.from({ length: 60 }, () => "word").join(" ")
    const refused = composition({ title: long, text: long }, deck, measure, later)
    expect(refused).toMatchObject({ field: "title" })
  })
})

describe("compose hands the exhibit to its block", () => {
  it("blanks the block's sample title, subtitle, source and focus, which the slide owns", () => {
    const exhibit = made({
      title: "Spend by channel",
      exhibit: {
        block: "bar",
        rows: [
          ["A", 3],
          ["B", 2],
        ],
      },
    })
    const block = exhibit.places.find((place) => place.kind === "block")
    expect(block).toMatchObject({ exhibit: { title: "", subtitle: "", source: "", focus: "" } })
  })

  it("blanks a left-out prop whose sample names one of the sample's own items", () => {
    const exhibit = made({
      title: "Four stages to launch",
      exhibit: {
        block: "stage-gate",
        stages: [
          { name: "Alpha", activities: "Staff only" },
          { name: "Beta", activities: "Invited customers" },
          { name: "Launch", activities: "Every customer" },
        ],
        gates: [
          { name: "Gate 1", criteria: "No Sev-1 for 14 days" },
          { name: "Gate 2", criteria: "Complaints under 0.3%" },
        ],
      },
    })
    expect(exhibit.places.find((place) => place.kind === "block")).toMatchObject({ exhibit: { current: "" } })
  })

  it("keeps a title the block cannot do without", () => {
    const exhibit = made({
      title: "Approve the plan",
      exhibit: { block: "recommendation", statement: "Approve the plan", reasons: ["It pays back in a year"] },
    })
    expect(exhibit.places.find((place) => place.kind === "block")).toMatchObject({
      exhibit: { title: "Recommendation" },
    })
  })

  it("takes a list where the block's sample is lines of text", () => {
    const exhibit = made({
      title: "Steering decides today",
      exhibit: {
        block: "decisions-needed",
        decisions: [
          {
            decision: "Approve the budget",
            options: ["Approve £1.85M", "Approve £1.90M"],
            decides: "Steering",
            date: "3 Dec",
          },
        ],
      },
    })
    expect(exhibit.places.find((place) => place.kind === "block")).toMatchObject({
      exhibit: { decisions: [{ options: "Approve £1.85M\nApprove £1.90M" }] },
    })
  })

  it("widens a rail whose exhibit needs more room than the rail gives", () => {
    const decisions = [{ decision: "Approve", options: "Yes\nNo", decides: "Board", date: "1 Mar" }]
    const widened = made({
      title: "Who decides",
      layout: "rail",
      text: "Each decision unblocks the next gate.",
      exhibit: { block: "decisions-needed", decisions },
    })
    expect(widened.layout).toBe("split")
    const alone = made({ title: "Who decides", layout: "rail", exhibit: { block: "decisions-needed", decisions } })
    expect(alone.layout).toBe("exhibit")
  })

  it("refuses a diagram past what a slide holds with the reason, instead of a poster the body cannot fit", () => {
    const part = (name: string, layer: string) => ({
      name,
      layer,
      type: "Service",
      technology: "Go",
      does: "Does work",
    })
    const elements = [
      part("Payments API", "Write path"),
      part("Kafka", "Events"),
      part("Fraud scorer", "Consumers"),
      part("PSP adapters", "Consumers"),
      part("Ledger", "Consumers"),
      part("Notifications", "Consumers"),
    ]
    const links = [
      { from: "Payments API", to: "Kafka", over: "events", says: "Publishes intents" },
      ...elements.slice(2).map(({ name }) => ({ from: "Kafka", to: name, over: "events", says: "Feeds events" })),
    ]
    const refused = composition(
      { title: "Consumers do the rest", exhibit: { block: "architecture", elements, links, path: [] } },
      deck,
      measure,
      later,
    )
    expect(refused).toMatchObject({ field: "exhibit", note: expect.stringContaining('name: "kit/architecture"') })
  })

  it("blanks a left-out list whose sample names parts the given data replaces", () => {
    const exhibit = made({
      title: "Two services",
      exhibit: {
        block: "architecture",
        elements: [
          { name: "Web", layer: "Edge", type: "App", technology: "React", does: "Takes orders" },
          { name: "Orders", layer: "Services", type: "Service", technology: "Go", does: "Stores orders" },
        ],
        links: [{ from: "Web", to: "Orders", over: "HTTPS", says: "Places orders" }],
      },
    })
    expect(exhibit.places.find((place) => place.kind === "block")).toMatchObject({ exhibit: { path: [] } })
  })

  it("widens the split's exhibit column for a block wider than two thirds, keeping the notes beside it", () => {
    const stacked = made({
      title: "Who decides",
      text: "Each decision unblocks the next gate.",
      exhibit: {
        block: "decisions-needed",
        decisions: [{ decision: "Approve", options: "Yes\nNo", decides: "Board", date: "1 Mar" }],
      },
    })
    const block = stacked.places.find((place) => place.kind === "block")!
    const dek = stacked.places.find((place) => place.kind === "text" && place.text.startsWith("Each decision"))!
    expect(block.box.w).toBeGreaterThanOrEqual(1144)
    expect(block.box.w).toBeLessThan(1680)
    expect(dek.box.x).toBeGreaterThan(block.box.x + block.box.w)
  })
})
