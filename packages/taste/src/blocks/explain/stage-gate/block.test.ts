import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { minimum } = blocks().find(({ name }) => name === "stage-gate")!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, look = "consulting", format = formats[0]!, room: { w?: number } = {}) {
  const { theme } = style(look)!
  const tree = block("stage-gate", props, { theme, size: format.size, room })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, ...room } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], from: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const own = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const name = doom.propOf(stored, "name") ?? ""
      boxes.set(name, own)
      nodes.set(name, stored)
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name),
    words: (name: string) => {
      const node = nodes.get(name)
      return node === undefined ? undefined : doom.propOf(node, "text")?.chars
    },
    shape: (name: string) => doom.propOf(nodes.get(name)!, "geometry"),
    lists: (name: string) => doom.propOf(nodes.get(name)!, "text")!.paras.map(({ list }) => list),
    fill: (name: string) => doom.propOf(nodes.get(name)!, "fills")?.[0],
    problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`stage gate drew ${JSON.stringify(props)}`)
}

const stages = ["Plan", "Design", "Build", "Operate"]
const gates = ["Budget approval", "Contract award", "Hand-over approval"]
const centre = ({ x, w }: Box) => x + w / 2
const gate = (name: string) => ({ name, criteria: "" })
const drawnGates = gates.map(gate)

describe("the stage gate", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own size and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, minimum).problems).toEqual([])
      })

  it("fits three stages and two gates, four lines of activity each, in the card's smallest box of 930 px", () => {
    const three = {
      stages: [
        { name: "Plan", activities: "Define the need\nScreen the options\nEstimate the cost\nAgree the scope" },
        { name: "Build", activities: "Tender the work\nLay the track\nTest the line\nTrain the staff" },
        { name: "Operate", activities: "Open the line\nRun the service\nSettle the accounts\nPublish lessons" },
      ],
      gates: [
        { name: "Budget approval", criteria: "Go when the case returns $1.50 per $1" },
        { name: "Hand-over approval", criteria: "Go when the safety tests pass" },
      ],
      current: "Build",
    }
    for (const format of formats)
      for (const { id } of styles) expect(drawn(three, id, format, { w: 930 }).problems, id).toEqual([])
  })

  it("puts a gate diamond between each pair of stages, in one row, in order", () => {
    const map = drawn({})
    const row = [0, 1, 2, 3].flatMap((at) => [
      map.box(`Stage: ${stages[at]!}`)!,
      ...(at < 3 ? [map.box(`Diamond: ${gates[at]!}`)!] : []),
    ])
    for (const [at, box] of row.entries()) if (at > 0) expect(box.x).toBeGreaterThan(row[at - 1]!.x + row[at - 1]!.w)
    for (const gate of gates) expect(map.shape(`Diamond: ${gate}`)).toEqual({ kind: "preset", name: "diamond" })
    const chevron = map.box("Stage: Plan")!
    const diamond = map.box("Diamond: Budget approval")!
    expect(diamond.y + diamond.h / 2).toBeCloseTo(chevron.y + chevron.h / 2, 0)
  })

  it("names each gate by its decision over its diamond, as go or no-go, with what must be shown to pass", () => {
    const map = drawn({})
    expect(map.words("Gate: Contract award")).toBe("Contract award")
    expect(map.words("Standing: Contract award")).toBe("Gate 2: Go / no-go")
    expect(map.words("Criteria: Contract award")).toBe("Go when the best bid fits the approved budget")
    for (const gate of gates) {
      const words = map.box(`Decision: ${gate}`)!
      expect(centre(words)).toBeCloseTo(centre(map.box(`Diamond: ${gate}`)!), 0)
      expect(words.y + words.h).toBeLessThanOrEqual(map.box(`Diamond: ${gate}`)!.y)
    }
  })

  it("marks the current stage, the stages before it done and the gates before it passed, in words", () => {
    const map = drawn({})
    expect(map.words("Standing: Budget approval")).toBe("Gate 1: Passed")
    expect(stages.map((name) => map.words(`State: ${name}`))).toEqual(["Done", "Now", "Later", "Later"])
    expect(map.fill("Diamond: Budget approval")).not.toEqual(map.fill("Diamond: Contract award"))
    const bare = drawn({ current: "" })
    expect(bare.words("Standing: Budget approval")).toBe("Gate 1: Go / no-go")
    expect(bare.words("State: Plan")).toBeUndefined()
  })

  it("numbers each stage's items as steps in order, and bullets them when their order does not matter", () => {
    expect(drawn({}).lists("Activities: Plan")).toEqual(
      drawn({})
        .lists("Activities: Plan")
        .map(() => "number"),
    )
    expect(new Set(drawn({ marker: "bullet" }).lists("Activities: Plan"))).toEqual(new Set(["bullet"]))
  })

  it("prints nothing under a gate whose criteria are not set", () => {
    const map = drawn({ gates: [{ name: "Budget approval", criteria: "" }, ...drawnGates.slice(1)] })
    expect(map.words("Criteria: Budget approval")).toBeUndefined()
  })

  it("refuses nine stages, a missing gate and an unnamed gate, with the card's advice", () => {
    const nine = refusal({
      stages: Array.from({ length: 9 }, (_, at) => ({ name: `Stage ${String(at + 1)}`, activities: "" })),
      gates: Array.from({ length: 8 }, (_, at) => gate(`Gate ${String(at + 1)}`)),
      current: "",
    })
    expect(nine.message).toContain("group the stages under the gate that closes each group")
    expect(refusal({ gates: drawnGates.slice(1) }).field).toBe("gates")
    expect(refusal({ gates: [gate(""), ...drawnGates.slice(1)] }).message).toContain("Budget approval")
  })
})

it.each([
  [
    "two stages",
    {
      current: "",
      stages: Array.from({ length: 2 }, (_, at) => ({ name: `Part ${String(at + 1)}`, activities: "" })),
      gates: Array.from({ length: 1 }, (_, at) => ({ name: `Go ${String(at + 1)}`, criteria: "" })),
    },
    { field: "stages", code: "block-count", note: /one decision.* decisions needed/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("stage-gate", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes", () => {
  expect(notedDraw("stage-gate", {}).notes).toEqual([])
})
