import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "../../../index.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Placed = { readonly box: Box & { readonly rotation: number; readonly flipH: boolean; readonly flipV: boolean } }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

function drawn(props: object) {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("progress-bars", props, { theme, size })] }],
  })
  const layers: Drawn[] = []
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.push({ name: doom.propOf(stored, "name") ?? "", box, node: stored })
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const one = (name: string) => {
    const found = layers.filter((layer) => layer.name === name)
    expect(
      found.map(({ name: each }) => each),
      name,
    ).toEqual([name])
    return found[0]!
  }
  const inside = (name: string) => doom.childrenOf(grown.doom, one(name).node.id)
  return {
    at: (name: string) => one(name).box,
    has: (name: string) => layers.some((layer) => layer.name === name),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars,
    lines: (name: string) => layers.find((layer) => layer.name === name)!.node,
    align: (name: string) => doom.propOf(one(name).node, "text")!.paras.map((para) => para.align ?? "left"),
    fill: (name: string) => doom.propOf(inside(name)[0]!, "fills")?.[0],
    share: (name: string) => {
      const [filled] = inside(name).map(({ id }) => id)
      const found = layers.find((layer) => layer.node.id === filled)!
      return found.box.w / one(name).box.w
    },
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const targets = {
  title: "Renewable power is close to target; materials are far behind",
  subtitle: "Progress against published targets, end of FY26",
  goals: [
    { goal: "Sustainable materials", period: "by 2030", value: 15, target: 60 },
    { goal: "Renewable power", period: "by 2027", value: 72, target: 90 },
  ],
  focus: "",
  suffix: "%",
}

const [materials, power] = ["Sustainable materials", "Renewable power"]

const many = Array.from({ length: 8 }, (_, at) => ({
  goal: `Goal number ${String(at + 1)}`,
  period: "by 2030",
  value: at,
  target: 10,
}))

describe("the progress bars block", () => {
  it("fills each track to its own target and gives every goal the same track", () => {
    const map = drawn(targets)
    expect(map.text("Scale label")).toBe("Share of target")
    expect(map.at("Scale label").x).toBeCloseTo(map.at(`Bar: ${materials}`).x)
    expect(map.share(`Bar: ${materials}`)).toBeCloseTo(15 / 60)
    expect(map.share(`Bar: ${power}`)).toBeCloseTo(72 / 90)
    expect(map.at(`Bar: ${power}`).w).toBeCloseTo(map.at(`Bar: ${materials}`).w)
    expect(map.at(`Bar: ${power}`).x).toBeCloseTo(map.at(`Bar: ${materials}`).x)
    expect(map.problems()).toEqual([])
  })

  it("states each goal's current value and its target with the period, beside the track", () => {
    const map = drawn(targets)
    expect([map.text(`Value: ${materials}`), map.text(`Target: ${materials}`)]).toEqual(["15%", "60% target by 2030"])
    expect([map.text(`Value: ${power}`), map.text(`Target: ${power}`)]).toEqual(["72%", "90% target by 2027"])
    expect(map.at(`Value: ${materials}`).x).toBeGreaterThanOrEqual(
      map.at(`Bar: ${materials}`).x + map.at(`Bar: ${materials}`).w,
    )
    expect(map.text(`Name: ${materials}`)).toBe("Sustainable materials")
    expect(map.text("Actual label")).toBe("Actual")
    expect(map.at("Actual label").x).toBeCloseTo(map.at(`Value: ${materials}`).x)
    for (const goal of [materials, power]) {
      const bar = map.at(`Bar: ${goal}`)
      const value = map.at(`Value: ${goal}`)
      const mid = bar.y + bar.h / 2
      expect(value.y + value.h / 2).toBeCloseTo(mid)
      expect(map.at(`Name: ${goal}`).y).toBeCloseTo(value.y)
      expect(map.at(`Target: ${goal}`).y).toBeGreaterThan(value.y + value.h)
    }
  })

  it("sets each goal's name against its track, so the names share a right edge", () => {
    const map = drawn(targets)
    expect([map.align(`Name: ${materials}`), map.align(`Name: ${power}`)]).toEqual([["right"], ["right"]])
    expect(map.at(`Name: ${materials}`).x + map.at(`Name: ${materials}`).w).toBeCloseTo(
      map.at(`Name: ${power}`).x + map.at(`Name: ${power}`).w,
    )
    expect(map.at(`Name: ${materials}`).x + map.at(`Name: ${materials}`).w).toBeLessThanOrEqual(
      map.at(`Bar: ${materials}`).x,
    )
  })

  it("fills the whole track and says the target is exceeded when a goal is past it", () => {
    const map = drawn({
      ...targets,
      goals: [{ goal: "Packaging recyclable", period: "by 2030", value: 91, target: 90 }],
    })
    expect(map.share("Bar: Packaging recyclable")).toBeCloseTo(1)
    expect([map.text("Value: Packaging recyclable"), map.text("Target: Packaging recyclable")]).toEqual([
      "91%",
      "90% target exceeded",
    ])
    expect(map.problems()).toEqual([])
  })

  it("keeps an empty track and says there is no data when a goal has no figure", () => {
    const map = drawn({
      ...targets,
      goals: [{ goal: "Water drawn from stressed basins", period: "by 2030", value: null, target: 40 }],
    })
    expect(map.share("Bar: Water drawn from stressed basins")).toBeCloseTo(0)
    expect([
      map.text("Value: Water drawn from stressed basins"),
      map.text("Target: Water drawn from stressed basins"),
    ]).toEqual(["No data yet", "40% target by 2030"])
    expect(map.problems()).toEqual([])
  })

  it("keeps two goals at the row height four goals get, instead of stretching to the box", () => {
    const two = drawn(targets)
    const four = drawn({
      ...targets,
      goals: [
        ...targets.goals,
        { goal: "Suppliers audited", period: "by 2028", value: 68, target: 100 },
        { goal: "Packaging recyclable", period: "by 2030", value: 41, target: 95 },
      ],
    })
    expect(two.at(`Goal: ${materials}`).h).toBeCloseTo(four.at(`Goal: ${materials}`).h)
    expect(two.at(`Bar: ${materials}`).h).toBeCloseTo(four.at(`Bar: ${materials}`).h)
    expect(two.at(`Goal: ${power}`).y - two.at(`Goal: ${materials}`).y).toBeCloseTo(
      four.at(`Goal: ${power}`).y - four.at(`Goal: ${materials}`).y,
    )
  })

  it("wraps a long goal name in its column and leaves every track the same length", () => {
    const map = drawn({
      ...targets,
      goals: [
        {
          goal: "Sustainable materials in net merchandise value across every market we trade in",
          period: "by 2030",
          value: 14,
          target: 60,
        },
        ...targets.goals.slice(1),
      ],
    })
    const long = "Sustainable materials in net merchandise value across every"
    expect(map.at(`Name: ${long}`).h).toBeGreaterThan(map.at(`Name: ${power}`).h)
    expect(map.at(`Bar: ${long}`).w).toBeCloseTo(map.at(`Bar: ${power}`).w)
    expect(map.problems()).toEqual([])
  })

  it("lights the goal in focus and mutes the rest", () => {
    const map = drawn({ ...targets, focus: "Renewable power" })
    expect(map.fill(`Bar: ${power}`)).toMatchObject({ color: { var: "accent1" } })
    expect(map.fill(`Bar: ${materials}`)).toMatchObject({ color: { var: "text2" } })
    expect(drawn(targets).fill(`Bar: ${materials}`)).toEqual(drawn(targets).fill(`Bar: ${power}`))
  })

  it("draws the block with no header when the title and subtitle are empty", () => {
    const map = drawn({ ...targets, title: "", subtitle: "" })
    expect(map.has("Header")).toBe(false)
    expect(map.problems()).toEqual([])
  })

  it("keeps every layer inside the block's own box at the minimum, default and half again in every style", () => {
    const { minimum } = blocks().find(({ name }) => name === "progress-bars")!
    const widths = (body: number) => [minimum.w, body, Math.min(body * 1.5, body)]
    for (const { id, theme: look } of styles)
      for (const format of formats) {
        const own = block("progress-bars", {}, { theme: look, size: format.size }).props as Placed
        for (const w of widths(own.box.w)) {
          const made = block("progress-bars", {}, { theme: look, size: format.size, room: { w } })
          const props = made.props as Placed
          const placed = { ...made, props: { ...made.props, box: { ...props.box, x: 0, y: 0, w } } }
          const grown = doom.doomFromTree({ theme: look, size: format.size, slides: [{ children: [placed] }] })
          const root = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)[0]!
          const past: string[] = []
          const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
            for (const node of nodes) {
              const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
              const name = doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name") ?? ""
              if (box.y + box.h > root.box.y + root.box.h + 0.01 || box.x + box.w > root.box.x + root.box.w + 0.01)
                past.push(name)
              walk(node.children, box)
            }
          }
          walk(root.children, { x: root.box.x, y: root.box.y })
          expect(past, `${id} ${format.name} at ${String(w)}`).toEqual([])
        }
      }
  })

  it("notes more than seven goals, and draws eight when the slide title carries the heading", () => {
    const eight = Array.from({ length: 8 }, (_, at) => ({
      goal: `Goal ${String(at + 1)}`,
      period: "by 2030",
      value: 10 + at,
      target: 60,
    }))
    expect(notesOf(() => drawn({}))).toEqual([])
    let bars: ReturnType<typeof drawn> | undefined
    expect(notesOf(() => (bars = drawn({ title: "", subtitle: "", goals: eight })))).toEqual([
      { field: "goals", code: "block-count", note: expect.stringContaining("8 goals are more than the 7") },
    ])
    expect(bars!.problems()).toEqual([])
  })

  it.each([
    [{ goals: many }, "box", "px of height"],
    [{ goals: [{ goal: "Customer trust", period: "by 2030", value: 2, target: 0 }] }, "goals", "no target above zero"],
    [{ goals: [{ goal: "Customer trust", period: "by 2030", value: 2, target: "high" }] }, "goals", "must be a list"],
    [{ focus: "Water" }, "focus", "Sustainable materials"],
  ])("refuses %j, naming %s", (change, field, said) => {
    expect(() => block("progress-bars", { ...targets, ...change }, { theme, size })).toThrow(
      expect.objectContaining({ field, message: expect.stringContaining(said) }),
    )
  })
})
