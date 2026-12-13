import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { checkLayout } from "./tree/index.js"
import { block, resolvedTree } from "./catalog/index.js"
import { rowsLayout } from "./families/rows/index.js"
import { lineProblems } from "./line-problems.js"
import { kitFor } from "./parts/index.js"
import { problemRules } from "./problem-rules.js"
import { styles } from "./variables/index.js"
import { formats, variablesOf } from "./variables/index.js"

const part = (name: string, layer: string, type = "Application") => ({
  name,
  layer,
  type,
  technology: layer ? "Go" : "",
  does: "Handles bookings",
})

const links = [
  { from: "Guest", to: "Web app", says: "Reserves rooms", over: "HTTPS" },
  { from: "Web app", to: "Booking store", says: "Saves bookings", over: "SQL" },
  { from: "Booking store", to: "Mail service", says: "Sends e-mail using", over: "SMTP" },
]

const measure = doom.measureWith({})

describe("C4 rows", () => {
  it("uses a row gutter when a card blocks the direct path to the side column", () => {
    const { theme } = styles[0]!
    const { size } = formats[0]!
    const kit = kitFor({ name: "rows-fixture" }, { theme, variables: variablesOf(theme, size) })
    const { child, lanes } = rowsLayout(
      {
        parts: [
          part("Web app", "Booking"),
          part("Gateway", "Booking"),
          part("Booking store", "Booking", "Database"),
          part("Mail service", "", "Software System"),
        ],
        zones: [{ name: "Booking", icon: "" }],
        links: [{ from: "Web app", to: "Mail service", says: "Sends e-mail using", over: "SMTP" }],
        limits: { across: 2 },
        gap: { column: 220, row: 96, people: 96, side: 80 },
        refuse: (field, note) => {
          throw new Error(`${field}: ${note}`)
        },
      },
      kit,
    )
    const tree = resolvedTree("rows-fixture", child, { theme, size })
    const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
    const slide = grown.slides[0]!
    const layers = doom.resolveSlide(grown.doom, slide, measure)
    expect(lanes.get("Web app to Mail service")).toEqual([expect.objectContaining({ axis: "y" })])
    expect(lineProblems(grown.doom, layers)).toEqual([])
    expect(doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules)).toEqual([])
  })

  it.each(formats.flatMap(({ name, size }) => styles.map(({ id, theme }) => [`${name}/${id}`, size, theme] as const)))(
    "routes one and two boundaries at the minimum, default and expanded sizes in %s",
    (_, size, theme) => {
      const kit = kitFor({ name: "rows-fixture" }, { theme, variables: variablesOf(theme, size) })
      for (const twoZones of [false, true]) {
        const zones = [{ name: "Booking", icon: "" }, ...(twoZones ? [{ name: "Records", icon: "" }] : [])]
        const { child, lanes } = rowsLayout(
          {
            parts: [
              part("Guest", "", "Person"),
              part("Web app", "Booking"),
              part("Booking store", twoZones ? "Records" : "Booking", "Database"),
              part("Mail service", "", "Software System"),
            ],
            zones,
            links,
            limits: { across: 2 },
            gap: { column: 220, row: 96, people: 96, side: 80 },
            refuse: (field, note) => {
              throw new Error(`${field}: ${note}`)
            },
          },
          kit,
        )
        checkLayout(child)
        const tree = resolvedTree("rows-fixture", child, { theme, size })
        const props = tree.props
        if (typeof props !== "object" || props.box === undefined) throw new Error("Expected a fixed layout")
        const box = props.box
        const expanded = { ...box, w: Math.min(box.w * 1.5, size.w), h: Math.min(box.h * 1.5, size.h) }
        for (const room of [undefined, box, expanded]) {
          const placed = room === undefined ? tree : { ...tree, props: { ...props, box: room } }
          const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
          const slide = grown.slides[0]!
          const layers = doom.resolveSlide(grown.doom, slide, measure)
          expect(doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules)).toEqual([])
          expect(lineProblems(grown.doom, layers)).toEqual([])
          const routes = layers[0]!.children.flatMap(({ geometry }) => (geometry?.kind === "line" ? [geometry] : []))
          expect(routes).toHaveLength(links.length)
          expect(lanes.size).toBe(links.length)
          const beside = layers[0]!.children.filter(({ id }) =>
            /label$/u.test(doom.propOf(grown.doom.nodes.get(id as doom.NodeId), "name") ?? ""),
          ).length
          for (const route of routes) {
            expect(route.arrows).toEqual(["none", "triangle"])
            expect(route.points.length).toBeLessThanOrEqual(4)
          }
          expect(routes.filter(({ label }) => label !== undefined).length + beside).toBe(links.length)
        }
      }
    },
  )
})

describe("container-view slide limits", () => {
  it.each(
    formats.flatMap(({ name, size }) => styles.map(({ id, theme }) => [`${name}/${id}`, name, size, theme] as const)),
  )("fits two rows of containers and three external systems in %s", (_, format, size, theme) => {
    const across = format === "wide" ? 3 : 2
    const slots = ["A", "B", "C", "D", "E", "F"].slice(0, across * 2)
    const elements = [
      ...slots.map((name) => part(`Service ${name}`, "Booking", "API")),
      ...["Partner A", "Partner B", "Partner C"].map((name) => part(name, "", "Software System")),
    ]
    const services = slots.map((name) => `Service ${name}`)
    const relations = [
      ...services
        .slice(0, across)
        .map((from, index) => ({ from, to: services[index + across]!, says: "Sends orders", over: "HTTPS" })),
      { from: services[across - 1]!, to: "Partner A", says: "Checks stock", over: "HTTPS" },
      { from: services.at(-1)!, to: "Partner B", says: "Sends e-mail using", over: "SMTP" },
      { from: services.at(-1)!, to: "Partner C", says: "Sends receipts", over: "HTTPS" },
    ]
    const drawing = () =>
      block(
        "container-view",
        {
          finding: "Bookings reach partners",
          zones: [{ name: "Booking", icon: "" }],
          elements,
          links: relations,
        },
        { theme, size },
      )
    expect(drawing).not.toThrow()
  })
})

describe("container-view minimum", () => {
  it.each(formats.flatMap(({ name, size }) => styles.map(({ id, theme }) => [`${name}/${id}`, size, theme] as const)))(
    "fits two containers, a person and a side system at its minimum width in %s",
    (_, size, theme) => {
      const drawing = block(
        "container-view",
        {
          finding: "The app stores bookings",
          zones: [{ name: "Booking", icon: "" }],
          elements: [
            part("Booking store", "Booking", "Database"),
            part("Web app", "Booking", "Web app"),
            part("Guest", "", "Person"),
            part("Mail service", "", "Software System"),
          ],
          links: [
            links[0],
            links[1],
            { from: "Web app", to: "Mail service", says: "Sends e-mail using", over: "SMTP" },
          ],
        },
        { size, theme, room: { w: size.w > size.h * 1.5 ? 1480 : 1220, h: 640 } },
      )
      const props = drawing.props
      if (typeof props !== "object") throw new Error("Expected the container diagram to have a box")
      expect(props.sizing?.minW).toBeLessThanOrEqual(size.w > size.h * 1.5 ? 1480 : 1220)
    },
  )
})

describe("C4 gutter limits", () => {
  const props = {
    finding: "One booking app saves every reservation and sends every confirmation",
    zones: [{ name: "Studio Bookings", icon: "" }],
    elements: [
      { name: "Musician", layer: "", type: "Person", technology: "", does: "Reserves a rehearsal studio" },
      {
        name: "Booking app",
        layer: "Studio Bookings",
        type: "Web app",
        technology: "Cloud Run",
        does: "Takes reservations",
      },
      {
        name: "Reservation database",
        layer: "Studio Bookings",
        type: "Database",
        technology: "PostgreSQL",
        does: "Holds reservations",
      },
      { name: "Mail relay", layer: "", type: "Software System", technology: "", does: "Sends confirmations" },
    ],
    links: [
      { from: "Musician", to: "Booking app", says: "Reserves a studio", over: "HTTPS" },
      { from: "Booking app", to: "Reservation database", says: "Saves reservations", over: "SQL" },
      { from: "Booking app", to: "Mail relay", says: "Sends confirmations", over: "SMTP" },
    ],
  }
  const { theme } = styles[0]!
  const { size } = formats[0]!
  const withSays = (says: string) => ({
    ...props,
    links: props.links.map((each) => (each.to === "Reservation database" ? { ...each, says } : each)),
  })

  it("names the order that clears a blocked link, and a two-word label clears its own link", () => {
    expect(() => block("container-view", props, { theme, size })).toThrow(
      /List elements in this order, keeping every link: Musician, Reservation database, Booking app, Mail relay/,
    )
    expect(() => block("container-view", withSays("Saves rows"), { theme, size })).not.toThrow(/shorten "Saves rows"/)
  })
})
