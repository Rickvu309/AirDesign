import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, blockDefinitions } from "./catalog/index.js"
import { lineProblems } from "./line-problems.js"
import { problemRules } from "./problem-rules.js"
import { styles } from "./variables/index.js"
import { landscapePoster, servicesPoster } from "./testing/estate-posters.js"
import { formats } from "./variables/index.js"
import { notedDraw } from "./testing/noted-draw.js"

const measure = doom.measureWith({})
const wide = formats.find(({ name }) => name === "wide")!.size
const looks = formats.flatMap(({ name, size }) =>
  styles.map(({ id, theme }) => [`${name}/${id}`, size, theme] as const),
)
const posters = styles.map(({ id, theme }) => [id, theme] as const)

function drawn(
  name: string,
  props: Record<string, unknown>,
  size: (typeof formats)[number]["size"],
  theme: (typeof styles)[number]["theme"],
) {
  const tree = block(name, props, { theme, size })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const slide = grown.slides[0]!
  const layers = doom.resolveSlide(grown.doom, slide, measure)
  const root = doom.readNodeId(layers[0]!.id)!
  const lines = layers[0]!.children.flatMap(({ geometry }) => (geometry?.kind === "line" ? [geometry] : []))
  const crossings = lineProblems(grown.doom, layers, "slide").reduce(
    (count, problem) => count + (problem.code === "line-crossing" ? problem.count : 0),
    0,
  )
  return {
    form: doom.propOf(grown.doom.nodes.get(root), "origin")?.form,
    problems: [
      ...doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules),
      ...lineProblems(grown.doom, layers),
    ],
    lines,
    crossings,
    words: [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars ?? ""),
    nodes: grown.doom.nodes,
  }
}

const deck = { theme: styles[0]!.theme, size: wide }
const defaults = (name: string) =>
  Object.fromEntries(Object.entries(blockDefinitions.get(name)!.props).map(([key, { default: value }]) => [key, value]))
const landscape = defaults("system-landscape")
const services = defaults("microservices-map")

describe.each(["system-landscape", "microservices-map"])("%s", (name) => {
  it.each(looks)("draws its default with no problem, no crossing and at most two bends in %s", (_, size, theme) => {
    const { problems, lines, crossings, form } = drawn(name, {}, size, theme)
    expect(form).toBeUndefined()
    expect(problems).toEqual([])
    expect(crossings).toBe(0)
    for (const line of lines) expect(line.points.length).toBeLessThanOrEqual(4)
  })

  it.each(posters)("draws its poster on 16:9 with no problem in %s", (_, theme) => {
    const { problems, lines, crossings, form } = drawn(
      name,
      name === "system-landscape" ? landscapePoster : servicesPoster,
      wide,
      theme,
    )
    expect(form).toBe("poster")
    expect(problems).toEqual([])
    expect(crossings).toBe(0)
    for (const line of lines) expect(line.points.length).toBeLessThanOrEqual(4)
  })
})

describe("system-landscape", () => {
  const owners = landscape.elements as readonly Record<string, string>[]
  const ownerLines = (words: readonly string[]) =>
    words.filter((text) => owners.some(({ owner = "" }) => owner !== "" && text === `Owner: ${owner}`))

  it("names every owner in its sample in sentence case", () => {
    const { words } = drawn("system-landscape", {}, wide, deck.theme)
    expect(ownerLines(words)).toHaveLength(6)
    expect(words.some((text) => text.includes("to be agreed"))).toBe(false)
    expect(words.some((text) => text.includes("SOFTWARE SYSTEM"))).toBe(false)
  })

  it("shows no owner line for a blank owner", () => {
    const elements = owners.map((part, index) => (index === 1 ? { ...part, owner: "" } : part))
    const { words, problems } = drawn("system-landscape", { elements }, wide, deck.theme)
    expect(problems).toEqual([])
    expect(ownerLines(words)).toHaveLength(5)
    expect(words.some((text) => /to be agreed/u.test(text))).toBe(false)
  })

  it("moves an estate past the slide limits to the poster under size auto", () => {
    const poster = landscapePoster
    expect(drawn("system-landscape", { ...poster, size: "auto" }, wide, deck.theme).form).toBe("poster")
    const small = notedDraw("system-landscape", { ...poster, size: "slide" }, deck)
    expect(small.notes).toContainEqual(
      expect.objectContaining({ code: "block-count", note: expect.stringContaining("Use size poster") }),
    )
    expect(small.refused).toMatch(/px/)
  })

  it.each([
    ["one domain", { zones: [{ name: "Sales" }] }, "system-context"],
    [
      "a container in a domain",
      {
        elements: (landscape.elements as readonly Record<string, string>[]).map((part, index) =>
          index === 0 ? { ...part, type: "Container" } : part,
        ),
      },
      "container-view",
    ],
  ])("refuses %s and names the close block", (_, change, words) => {
    expect(() => block("system-landscape", { ...landscape, ...change }, deck)).toThrow(words)
  })

  it.each([
    [
      "no flow between domains",
      { links: [{ from: "Billing system", to: "General ledger", says: "Posts invoices", over: "SFTP" }] },
      "different domains",
    ],
    [
      "a focal system",
      {
        links: [
          { from: "Customer portal", to: "Shipment tracker", says: "Sends bookings", over: "HTTPS" },
          { from: "Shipment tracker", to: "Billing system", says: "Sends deliveries", over: "Kafka" },
          { from: "Warehouse system", to: "Shipment tracker", says: "Sends stock", over: "HTTPS" },
        ],
      },
      "focal system",
    ],
  ])("notes %s and draws it", (_, change, words) => {
    expect(notedDraw("system-landscape", { ...landscape, ...change }, deck)).toMatchObject({
      notes: [{ field: "links", code: "block-form", note: expect.stringContaining(words) }],
      refused: undefined,
      problems: [],
    })
  })

  it("refuses a poster with a fifth domain and offers a split", () => {
    const poster = landscapePoster
    const zones = [...(poster.zones as readonly unknown[]), { name: "Legal" }]
    const elements = [
      ...(poster.elements as readonly unknown[]),
      { name: "Contract store", layer: "Legal", does: "Holds contracts" },
    ]
    expect(() => block("system-landscape", { ...poster, zones, elements }, deck)).toThrow("estate summary")
  })
})

describe("microservices-map", () => {
  it("draws events and calls solid, the lit event route at its heavier weight, each with its contract", () => {
    const { nodes } = drawn("microservices-map", {}, wide, deck.theme)
    const lines = [...nodes.values()].filter(
      (node) => doom.propOf(node, "geometry")?.kind === "line" && !doom.propOf(node, "name")?.includes(" owns "),
    )
    const tethers = [...nodes.values()].filter((node) => doom.propOf(node, "name")?.includes(" owns "))
    expect(tethers.map((node) => doom.propOf(node, "name"))).toEqual([
      "Charges owns Ledger",
      "Order service owns Order store",
    ])
    const heaviest = Math.max(...lines.map((node) => Number(doom.propOf(node, "stroke")?.weight ?? 0)))
    const lit = lines.filter((node) => doom.propOf(node, "stroke")?.weight === heaviest)
    expect(lines).toHaveLength(3)
    expect(lines.filter((node) => doom.propOf(node, "stroke")?.dash === "dash")).toEqual([])
    expect(lit.map((node) => doom.propOf(node, "text")?.chars)).toEqual([
      expect.stringContaining("PaymentMade"),
      expect.stringContaining("PaymentMade"),
    ])
  })

  const links = services.links as readonly Record<string, string>[]
  it.each([
    ["one lane", { zones: [{ name: "Ordering", team: "Checkout team" }] }, "container-view"],
    [
      "a lane with no team",
      {
        zones: [
          { name: "Ordering", team: "" },
          { name: "Payments", team: "Money team" },
        ],
      },
      "team",
    ],
    [
      "a service without its store",
      {
        elements: (services.elements as readonly Record<string, string>[]).map((part) =>
          part.name === "Order store" ? { ...part, type: "Worker" } : part,
        ),
      },
      "stateless service belongs in container-view",
    ],
    [
      "a missing gateway or bus",
      {
        elements: (services.elements as readonly Record<string, string>[]).filter(({ name }) => name !== "Event bus"),
        links: links.slice(0, 1),
      },
      "gateway",
    ],
    [
      "a store link",
      {
        links: [
          ...links,
          { from: "Order service", to: "Order store", says: "Saves orders", over: "SQL", kind: "call" },
        ],
      },
      "unlinked",
    ],
  ])("refuses %s", (_, change, words) => {
    expect(() => block("microservices-map", { ...services, ...change }, deck)).toThrow(words)
  })

  it.each([
    ["only calls", { links: links.map((link) => ({ ...link, kind: "call" })) }, "only calls or only events"],
    ["a bus that reaches one lane", { links: links.slice(0, 2) }, "fewer than two lanes"],
  ])("notes %s and draws it", (_, change, words) => {
    expect(notedDraw("microservices-map", { ...services, ...change }, deck)).toMatchObject({
      notes: [{ field: "links", code: "block-form", note: expect.stringContaining(words) }],
      refused: undefined,
      problems: [],
    })
  })

  it("moves a third lane to the poster under size auto", () => {
    const poster = servicesPoster
    expect(drawn("microservices-map", { ...poster, size: "auto" }, wide, deck.theme).form).toBe("poster")
    const small = notedDraw("microservices-map", { ...poster, size: "slide" }, deck)
    expect(small.notes).toContainEqual(
      expect.objectContaining({ code: "block-count", note: expect.stringContaining("Use size poster") }),
    )
    expect(small.refused).toMatch(/px/)
  })
})
