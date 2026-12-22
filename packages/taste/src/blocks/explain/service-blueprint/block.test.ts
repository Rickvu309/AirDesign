import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const consulting = styles.find(({ id }) => id === "consulting")!.theme
const house = styles.find(({ id }) => id === "house")!.theme

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, format = 0, room = {}, theme = consulting) {
  const { size } = formats[format]!
  const tree = block("service-blueprint", props, { theme, size, room })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const nodes = new Map<string, doom.Node>()
  const boxes = new Map<string, Box>()
  const strokes = new Map<string, { readonly weight: number; readonly dash: string }>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const layer = grown.doom.nodes.get(node.id as doom.NodeId)!
      const name = doom.propOf(layer, "name") ?? ""
      boxes.set(name, box)
      nodes.set(name, layer)
      const stroke = doom.propOf(layer, "stroke") as { weight: number; dash: string } | undefined
      if (stroke !== undefined) strokes.set(name, stroke)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    text: JSON.stringify(tree),
    node: (name: string) => nodes.get(name)!,
    box: (name: string) => boxes.get(name),
    stroke: (name: string) => strokes.get(name),
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const lines = ["Line of interaction", "Line of visibility", "Line of internal interaction"]

describe("service-blueprint", () => {
  it("stacks the four lanes in order with the three named lines between them", () => {
    const blueprint = drawn({})
    const lanes = ["Customer actions", "Frontstage", "Backstage", "Support processes"].map(
      (lane) => blueprint.box(`Band: Lane: ${lane}`)!.y,
    )
    const between = lines.map((line) => blueprint.box(line)!.y)
    expect([lanes[0], between[0], lanes[1], between[1], lanes[2], between[2], lanes[3]]).toEqual(
      [...lanes, ...between].toSorted((one, two) => one - two),
    )
    expect(blueprint.problems()).toEqual([])
  })

  it("groups visible work in blue and internal work in mint with distinct owner labels", () => {
    const map = drawn({})
    const fill = (name: string) => doom.propOf(map.node(name), "fills")?.[0]
    const text = (name: string) => doom.propOf(map.node(name), "text")?.spans[0]
    const customer = fill("Customer actions: Reports the fault")
    const backstage = fill("Backstage: Reports the fault")
    expect(customer).toEqual(fill("Frontstage: Reports the fault"))
    expect(backstage).toEqual(fill("Support processes: Reports the fault"))
    expect(customer).not.toEqual(backstage)
    expect(text("Lane: Backstage")).toMatchObject({ font: "Montserrat", bold: true, case: "upper" })
    expect(text("Lane: Backstage owner")).toMatchObject({ font: "Montserrat", italic: true })
    expect(text("Backstage: Reports the fault words")?.color).toEqual(text("Lane: Backstage")?.color)
    expect(text("Lane: Customer actions")?.color).not.toEqual(text("Lane: Backstage")?.color)
  })

  it("draws the line of visibility solid and heavier than the two dashed lines", () => {
    const blueprint = drawn({})
    const [interaction, visibility, internal] = lines.map((line) => blueprint.stroke(line)!)
    expect(visibility!.dash).toBe("solid")
    expect(interaction!.dash).toBe("dash")
    expect(internal!.dash).toBe("dash")
    expect(visibility!.weight).toBeGreaterThan(interaction!.weight)
  })

  it("uses an open head at each receiving end and keeps the arrows as strong as the visibility line", () => {
    const map = drawn({})
    const next = "Next: Drops the parcel to Waits for news"
    const both = "Link: Reports the fault customer to frontstage"
    const back = "Link: Gets the refund support to backstage"
    for (const link of [next, both, back]) {
      expect(map.stroke(link)?.weight).toBe(map.stroke("Line of visibility")!.weight)
      expect(doom.propOf(map.node(link), "geometry")).toMatchObject({
        arrows: [link === both ? "arrow" : "none", "arrow"],
      })
    }
  })

  it("leaves an empty cell empty and still links the actions around it", () => {
    const blueprint = drawn({})
    expect(blueprint.box("Frontstage: Drops the parcel")).toBeUndefined()
    expect(blueprint.text).toContain("Link: Drops the parcel customer to backstage")
    expect(blueprint.text).toContain("Next: Drops the parcel to Waits for news")
  })

  it("keys only the marks it uses, and no key without marks", () => {
    expect(drawn({}).text).toContain("Key: Moment of truth")
    expect(drawn({ marks: [{ step: "Gets the refund", lane: "customer", mark: "truth" }] }).text).not.toContain(
      "Key: Assumption",
    )
    expect(drawn({ marks: [] }).text).not.toContain("Marks key")
  })

  it("fits the standard format without a problem", () => {
    expect(drawn({}, 1).problems()).toEqual([])
  })

  const refused = (props: object) => () =>
    block("service-blueprint", props, { theme: consulting, size: formats[0]!.size })
  const steps = [
    { phase: "Ask", customer: "Calls the shop" },
    { phase: "Ask", customer: "Gives the order number" },
    { phase: "Fix", customer: "Gets a new kettle" },
  ]

  it.each([0, 1])("lines up time and evidence above each action in format %i", (format) => {
    const map = drawn({ title: "" }, format, { h: format === 0 ? 830 : 680 })
    const time = map.box("Time: Waits for news")!
    const seen = map.box("Seen: Waits for news")!
    const action = map.box("Customer actions: Waits for news")!
    expect(time.y + time.h).toBeLessThanOrEqual(seen.y)
    expect(seen.y + seen.h).toBeLessThanOrEqual(action.y)
    expect(time.x).toBe(action.x)
    expect(seen.x).toBe(action.x)
    expect(map.box("Improve: Waits for news")!.x).toBe(action.x)
    expect(map.problems()).toEqual([])
  })

  it("keeps a two-line improvement in the original standard slide box after an edit", () => {
    const map = drawn(
      {
        scenario: "gets a refund",
        steps: [
          { phase: "Ask", customer: "Reports the fault", frontstage: "Agent confirms the fault" },
          { phase: "Send back", customer: "Drops the parcel" },
          { phase: "Send back", customer: "Waits for news", improve: "Refund on the courier scan" },
          {
            phase: "Get refund",
            customer: "Gets the refund",
            evidence: "Bank app",
            time: "5 days",
            support: "Payments platform",
          },
        ],
      },
      1,
      { w: 1248, h: 680 },
      house,
    )
    const note = map.box("Improve: Waits for news")!
    expect(note.y + note.h).toBeLessThanOrEqual(680)
    expect(map.problems()).toEqual([])
  })

  it("keeps long words intact across five steps on a standard slide", () => {
    const map = drawn(
      {
        title: "",
        persona: "Library member",
        scenario: "borrows a book",
        steps: [
          { phase: "Find", customer: "Finds a book", backstage: "Looks up availability" },
          { phase: "Collect", customer: "Picks it up" },
          { phase: "Borrow", customer: "Scans card", frontstage: "Verifies membership" },
          { phase: "Borrow", customer: "Checks out book" },
          { phase: "Borrow", customer: "Saves receipt" },
        ],
        marks: [],
      },
      1,
      { w: 1248, h: 680 },
      house,
    )
    expect(map.problems()).toEqual([])
  })

  it("routes a result from support up to the customer across a blank lane", () => {
    const result = drawn({
      steps: [...steps.slice(0, 2), { ...steps[2], support: "Sends a replacement", direction: "up" }],
      marks: [],
    })
    expect(doom.propOf(result.node("Link: Gets a new kettle support to customer"), "geometry")).toMatchObject({
      start: { node: result.node("Support processes: Gets a new kettle").id, site: "t" },
      end: { node: result.node("Customer actions: Gets a new kettle").id, site: "b" },
      arrows: ["none", "arrow"],
    })
    expect(result.box("Time")).toBeUndefined()
    expect(result.box("Evidence")).toBeUndefined()
  })

  it.each([
    ["an unknown handoff direction", { steps: [{ ...steps[0], direction: "left" }, ...steps.slice(1)] }, "direction"],
    ["a lane with no name", { lanes: [{ lane: "" }, { lane: "B" }, { lane: "C" }, { lane: "D" }] }, /name every lane/],
    ["a step with no action", { steps: [...steps, { phase: "Fix", customer: " " }] }, /customer action/],
    ["a step with no phase", { steps: [...steps, { phase: "", customer: "Rates it" }] }, /phase/],
    [
      "a phase split in two",
      { steps: [...steps, { phase: "Ask", customer: "Rates it" }] },
      /keep the steps of "Ask" together/,
    ],
    [
      "a mark on no step",
      { steps, marks: [{ step: "Waves", lane: "customer", mark: "truth" }] },
      /not a customer action/,
    ],
    [
      "a mark on an empty cell",
      { steps, marks: [{ step: "Calls the shop", lane: "backstage", mark: "truth" }] },
      /no backstage action/,
    ],
    [
      "an unknown mark",
      { steps, marks: [{ step: "Calls the shop", lane: "customer", mark: "pain" }] },
      /truth, unsupported or assumption/,
    ],
    [
      "a mark on an action named twice",
      {
        steps: [...steps, { phase: "Fix", customer: "Calls the shop" }],
        marks: [{ step: "Calls the shop", lane: "customer", mark: "truth" }],
      },
      /two steps are named "Calls the shop"/,
    ],
    [
      "an exchange with an empty lane",
      { steps: [{ ...steps[0]!, exchange: "frontstage" }, ...steps.slice(1)] },
      /no frontstage action for its exchange/,
    ],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ marks: [], ...props })).toThrow(note)
  })
})

it.each([
  [
    "two steps",
    {
      marks: [],
      steps: Array.from({ length: 2 }, (_, at) => ({
        phase: "Ask",
        customer: `Step ${String(at + 1)}`,
        backstage: "Checks it",
      })),
    },
    { field: "steps", code: "block-count", note: /this gives 2/ },
  ],
  [
    "a seventh step",
    {
      marks: [],
      steps: Array.from({ length: 7 }, (_, at) => ({
        phase: "Ask",
        customer: `Step ${String(at + 1)}`,
        backstage: "Checks it",
      })),
    },
    { field: "steps", code: "block-count", note: /7 steps are more than the 6 .* zoomed-in blueprint per phase/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("service-blueprint", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("service-blueprint", {}).notes).toEqual([])
  expect(
    notedDraw("service-blueprint", {
      marks: [],
      steps: Array.from({ length: 30 }, (_, at) => ({
        phase: "Ask",
        customer: `Step ${String(at + 1)}`,
        backstage: "Checks it",
      })),
    }).refused,
  ).toMatch(/^(box|steps): /)
})
