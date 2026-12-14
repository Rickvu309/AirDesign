import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, format = 0) {
  const { size } = formats[format]!
  const tree = block("service-blueprint", props, { theme, size })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const boxes = new Map<string, Box>()
  const strokes = new Map<string, { readonly weight: number; readonly dash: string }>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const layer = grown.doom.nodes.get(node.id as doom.NodeId)!
      const name = doom.propOf(layer, "name") ?? ""
      boxes.set(name, box)
      const stroke = doom.propOf(layer, "stroke") as { weight: number; dash: string } | undefined
      if (stroke !== undefined) strokes.set(name, stroke)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    text: JSON.stringify(tree),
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

  it("draws the line of visibility solid and heavier than the two dashed lines", () => {
    const blueprint = drawn({})
    const [interaction, visibility, internal] = lines.map((line) => blueprint.stroke(line)!)
    expect(visibility!.dash).toBe("solid")
    expect(interaction!.dash).toBe("dash")
    expect(internal!.dash).toBe("dash")
    expect(visibility!.weight).toBeGreaterThan(interaction!.weight)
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

  const refused = (props: object) => () => block("service-blueprint", props, { theme, size: formats[0]!.size })
  const steps = [
    { phase: "Ask", customer: "Calls the shop" },
    { phase: "Ask", customer: "Gives the order number" },
    { phase: "Fix", customer: "Gets a new kettle" },
  ]

  it.each([
    ["a lane with no name", { lanes: [{ lane: "" }, { lane: "B" }, { lane: "C" }, { lane: "D" }] }, /name every lane/],
    ["a step with no action", { steps: [...steps, { phase: "Fix", customer: " " }] }, /customer action/],
    ["a step with no phase", { steps: [...steps, { phase: "", customer: "Rates it" }] }, /phase/],
    [
      "a phase split in two",
      { steps: [...steps, { phase: "Ask", customer: "Rates it" }] },
      /keep the steps of "Ask" together/,
    ],
    [
      "a seventh step",
      { steps: Array.from({ length: 7 }, (_, at) => ({ phase: "Ask", customer: `Step ${String(at)}` })) },
      /zoomed-in blueprint per phase/,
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
