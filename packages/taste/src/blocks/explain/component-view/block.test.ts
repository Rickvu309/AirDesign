import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "../../../catalog/index.js"
import { lineProblems } from "../../../line-problems.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { sampleOf } from "../../../testing/samples.js"
import { formats } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const measure = doom.measureWith({})

const component = (name: string, extra: Record<string, string> = {}) => ({
  name,
  layer: "Account service",
  type: "Component",
  technology: "Java",
  does: "Reads accounts",
  ...extra,
})
const outsider = (name: string, type: string, technology = "") => ({
  name,
  layer: "",
  type,
  technology,
  does: "Calls the service",
})

const smallest = {
  finding: "Statements are read once",
  zones: [{ name: "Account service", icon: "", technology: "Spring Boot" }],
  elements: [
    component("StatementWriter"),
    component("AccountSummaryReader", { provides: "Summaries" }),
    outsider("Customer", "Person"),
  ],
  links: [
    { from: "Customer", to: "AccountSummaryReader", says: "Reads summaries", over: "HTTPS" },
    { from: "AccountSummaryReader", to: "StatementWriter", says: "Hands over", over: "Method call" },
  ],
}

const everyLook = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, size, theme] as const),
)

const problemsOf = (
  props: unknown,
  size: (typeof formats)[number]["size"],
  theme: (typeof styles)[number]["theme"],
  room?: { readonly w: number; readonly h: number },
) => {
  const drawing = block("component-view", props, { theme, size, ...(room === undefined ? {} : { room }) })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [drawing] }] })
  const slide = grown.slides[0]!
  const layers = doom.resolveSlide(grown.doom, slide, measure)
  return {
    drawing,
    layout: doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules),
    lines: lineProblems(grown.doom, layers),
  }
}

describe("component-view", () => {
  it.each(everyLook)("draws the default sample with no layout or line problems in %s", (_, size, theme) => {
    const { layout, lines } = problemsOf(sampleOf("component-view"), size, theme)
    expect(layout).toEqual([])
    expect(lines).toEqual([])
  })

  it.each(everyLook)("draws two unbreakable names and a person at the smallest box in %s", (_, size, theme) => {
    const { drawing, layout, lines } = problemsOf(smallest, size, theme, { w: 1120, h: 640 })
    const props = drawing.props
    if (typeof props !== "object") throw new Error("Expected the component diagram to have a box")
    expect(props.sizing?.minW).toBeLessThanOrEqual(1120)
    expect(layout).toEqual([])
    expect(lines).toEqual([])
  })

  it.each(everyLook)("draws the most components and three neighbours in %s", (_, size, theme) => {
    const wide = size.w > size.h * 1.5
    const across = wide ? 3 : 2
    const names = ["Cart", "Pricing", "Stock", "Offers", "Orders", "Ledger"].slice(0, across * 2)
    const [top, bottom] = [names[across - 1]!, names[2 * across - 1]!]
    const needs = (name: string) =>
      name === top ? { provides: "Prices" } : name === bottom ? { requires: "Payments" } : {}
    const { layout, lines } = problemsOf(
      {
        finding: "Pricing is the only entrance",
        zones: [{ name: "Account service", icon: "", technology: "Spring Boot" }],
        elements: [
          ...names.map((name) => component(name, needs(name))),
          outsider("Web shop", "Container", "React"),
          outsider("Payment provider", "Software System"),
          outsider("Order database", "Container", "PostgreSQL"),
        ],
        links: [
          { from: "Web shop", to: top, says: "Prices carts", over: "HTTPS" },
          { from: bottom, to: "Payment provider", says: "Charges cards", over: "HTTPS" },
          { from: bottom, to: "Order database", says: "Saves orders", over: "SQL" },
          ...names
            .slice(0, -1)
            .flatMap((name, at) =>
              name === top || (at + 1) % across === 0
                ? []
                : [{ from: name, to: names[at + 1]!, says: "Hands over", over: "Method call" }],
            ),
        ],
      },
      size,
      theme,
    )
    expect(layout).toEqual([])
    expect(lines).toEqual([])
  })
})

describe("component-view signature", () => {
  const { theme } = styles[0]!
  const { size } = formats[1]!
  const draw = (change: (sample: typeof smallest) => unknown) => () =>
    block("component-view", change(structuredClone(smallest)), { theme, size })

  it("draws the smallest fixture", () => {
    expect(draw((sample) => sample)).not.toThrow()
  })

  it("says the opened container's technology in its tab and its job under the tab", () => {
    const drawing = JSON.stringify(
      draw((sample) => ({
        ...sample,
        zones: [{ ...sample.zones[0]!, does: "Reads and writes statements" }],
      }))(),
    )
    expect(drawing).toContain('"chars":"Account service   Spring Boot, Java"')
    expect(drawing).toContain('"chars":"Reads and writes statements"')
    expect(drawing).not.toMatch(/CONTAINER/u)
  })

  it("sends a whole system with no opened container to container-view", () => {
    expect(draw((sample) => ({ ...sample, zones: [] }))).toThrow(/container-view/)
  })

  it("asks for separate views when two containers are opened", () => {
    const two = (sample: typeof smallest) => ({
      ...sample,
      zones: [...sample.zones, { name: "Statement store", icon: "", technology: "Spring Boot" }],
    })
    expect(draw(two)).toThrow(/separate component view/)
  })

  it("sends containers inside the boundary to container-view", () => {
    expect(
      draw((sample) => ({
        ...sample,
        elements: sample.elements.map((part) =>
          part.name === "StatementWriter" ? { ...part, type: "Container" } : part,
        ),
      })),
    ).toThrow(/must be a component.*container-view/)
  })

  it("asks for the technology of the opened container", () => {
    expect(draw((sample) => ({ ...sample, zones: [{ name: "Account service", icon: "", technology: "" }] }))).toThrow(
      /Name the technology of "Account service"/,
    )
  })

  it("asks for the technology of every component", () => {
    expect(
      draw((sample) => ({
        ...sample,
        elements: sample.elements.map((part) => (part.name === "StatementWriter" ? { ...part, technology: "" } : part)),
      })),
    ).toThrow(/Name the technology for "StatementWriter"/)
  })

  it("asks for the interface a component provides when an outsider calls it", () => {
    expect(
      draw((sample) => ({
        ...sample,
        elements: sample.elements.map((part) => ("provides" in part ? { ...part, provides: "" } : part)),
      })),
    ).toThrow(/interface "AccountSummaryReader" provides in provides for the call "Customer to AccountSummaryReader"/)
  })

  it("asks for the interface a component requires when it calls an outsider", () => {
    expect(
      draw((sample) => ({
        ...sample,
        elements: [...sample.elements, outsider("Statement store", "Container", "PostgreSQL")],
        links: [
          ...sample.links,
          { from: "StatementWriter", to: "Statement store", says: "Saves statements", over: "SQL" },
        ],
      })),
    ).toThrow(/interface "StatementWriter" requires in requires/)
  })

  it("asks for the interface of a component-to-component call when there are no outsiders", () => {
    expect(
      draw((sample) => ({
        ...sample,
        elements: sample.elements.filter(({ name }) => name !== "Customer"),
        links: sample.links.slice(1),
      })),
    ).toThrow(/interface "StatementWriter" provides/)
    expect(
      draw((sample) => ({
        ...sample,
        elements: sample.elements
          .filter(({ name }) => name !== "Customer")
          .map((part) => (part.name === "StatementWriter" ? { ...part, provides: "Statements" } : part)),
        links: sample.links.slice(1),
      })),
    ).not.toThrow()
  })

  it("keeps outsiders opaque by refusing calls between two of them", () => {
    expect(
      draw((sample) => ({
        ...sample,
        elements: [...sample.elements, outsider("Statement store", "Container", "PostgreSQL")],
        links: [...sample.links, { from: "Customer", to: "Statement store", says: "Reads statements", over: "SQL" }],
      })),
    ).toThrow(/touch a component/)
  })

  it("links every outsider to a component", () => {
    expect(
      draw((sample) => ({ ...sample, elements: [...sample.elements, outsider("Mail relay", "Software System")] })),
    ).toThrow(/Link "Mail relay" directly to a component/)
  })

  it("refuses names too long for the widest card", () => {
    expect(
      draw((sample) => ({
        ...sample,
        elements: sample.elements.map((part) =>
          part.name === "StatementWriter" ? { ...part, name: "StatementWriterAndAccountSummaryReader" } : part,
        ),
        links: sample.links.map((link) => ({
          ...link,
          to: link.to === "StatementWriter" ? "StatementWriterAndAccountSummaryReader" : link.to,
        })),
      })),
    ).toThrow(/Shorten the longest word/)
  })
})

it("notes more people and neighbours than read well, and refuses only what cannot fit", () => {
  const some = (count: number, name: string) => Array.from({ length: count }, (_, at) => `${name} ${String(at + 1)}`)
  const view = (inside: number, people: number, side: number) => {
    const kept = some(inside, "Part")
    const outside = [
      ...some(people, "User").map((name) => ({ name, type: "Person" })),
      ...some(side, "Service").map((name) => ({ name, type: "Container" })),
    ]
    const words = { technology: "Java", does: "Does work" }
    return {
      path: [],
      elements: [
        ...kept.map((name) => ({
          name,
          layer: "Order service",
          type: "Component",
          provides: "Data",
          requires: "Data",
          ...words,
        })),
        ...outside.map((part) => ({ ...part, layer: "", ...words })),
      ],
      links: [
        ...kept.slice(1).map((to, at) => ({ from: kept[at]!, to, says: "Calls it", over: "Call" })),
        ...outside.map(({ name }, at) => ({ from: name, to: kept[at % inside]!, says: "Asks it", over: "HTTPS" })),
      ],
    }
  }
  expect(notedDraw("component-view", {}).notes).toEqual([])
  for (const [people, side, said] of [
    [3, 0, "3 people are more than the 2"],
    [0, 4, "4 neighbouring containers and software systems are more than the 3"],
  ] as const) {
    const drawn = notedDraw("component-view", view(4, people, side))
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toEqual([{ field: "elements", code: "block-count", note: expect.stringContaining(said) }])
  }
  const many = notedDraw("component-view", view(11, 0, 0))
  expect(many.notes[0]).toMatchObject({ code: "block-count", note: expect.stringContaining("11 components") })
  expect(many.refused).toMatch(/^box: .*px of height/)
})
