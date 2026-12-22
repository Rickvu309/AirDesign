import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object) {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("cause-and-effect", props, { theme, size })] }],
  })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      boxes.set(doom.propOf(stored, "name") ?? "", box)
      nodes.set(doom.propOf(stored, "name") ?? "", stored)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    names: () => [...boxes.keys()],
    box: (name: string) => boxes.get(name)!,
    node: (name: string) => nodes.get(name)!,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const cause = (name: string, evidence: string, role = "main") => ({ name, evidence, role })

const sample = {
  effect: "Churn rose to 9% in Q2 2026",
  causes: [
    cause("Prices rose 12% in March", "Price list of 1 March", "contributing"),
    cause("Support waits doubled", "Median wait 14 minutes in Q2"),
    cause("A rival launched a free tier", "Launch on 4 April"),
  ],
}

describe("cause and effect", () => {
  it("points every cause at the one effect, which stands apart from the causes", () => {
    const drawing = drawn(sample)
    for (const { name } of sample.causes) {
      const geometry = doom.propOf(drawing.node(`${name} to effect`), "geometry")
      expect(geometry?.kind === "line" && geometry.arrows, name).toEqual(["none", "triangle"])
      expect(drawing.box(name).x + drawing.box(name).w).toBeLessThan(drawing.box("Effect").x)
    }
    expect(doom.propOf(drawing.node("Effect"), "strokes")).toHaveLength(1)
    expect(doom.propOf(drawing.node(sample.causes[1]!.name), "strokes")).toEqual([])
    expect(drawing.problems()).toEqual([])
  })

  it("sets contributing causes above and below the main ones, drawn lighter", () => {
    const drawing = drawn({
      ...sample,
      causes: [...sample.causes, cause("Storms closed roads", "Warnings on 12 days", "contributing")],
    })
    const y = (name: string) => drawing.box(name).y
    expect(y("Prices rose 12% in March")).toBeLessThan(y("Support waits doubled"))
    expect(y("Storms closed roads")).toBeGreaterThan(y("A rival launched a free tier"))
    const weight = (name: string) => doom.propOf(drawing.node(`${name} to effect`), "stroke")?.weight ?? 0
    expect(weight("Storms closed roads")).toBeLessThan(weight("Support waits doubled"))
  })

  it("draws a cause without evidence dashed, as a question", () => {
    const drawing = drawn({ ...sample, causes: [...sample.causes, cause("Onboarding got slower", "")] })
    const guess = drawing.node("Onboarding got slower")
    expect(doom.propOf(guess, "stroke")?.dash).toBe("dash")
    expect(doom.propOf(guess, "text")?.chars).toMatch(/^Onboarding got slower\?\n/)
    expect(doom.propOf(drawing.node("Support waits doubled"), "stroke")?.dash).toBe("solid")
  })

  const refused = (props: object) => () => block("cause-and-effect", props, { theme, size })

  it.each([
    ["no effect", { ...sample, effect: " " }, /state the one effect/],
    [
      "an unknown role",
      { ...sample, causes: [...sample.causes.slice(1), cause("X", "Y", "root")] },
      /main or a contributing/,
    ],
    [
      "a cause named twice",
      { ...sample, causes: [...sample.causes, sample.causes[0]!] },
      /named "Prices rose 12% in March"/,
    ],
  ])("refuses %s", (_, props, message) => {
    expect(refused(props)).toThrow(message)
  })
})

it.each([
  [
    "one cause",
    {
      causes: Array.from({ length: 1 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        evidence: "Seen in the data",
        role: "main",
      })),
    },
    { field: "causes", code: "block-count", note: /thin argument/ },
  ],
  [
    "six causes",
    {
      causes: Array.from({ length: 6 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        evidence: "Seen in the data",
        role: "main",
      })),
    },
    { field: "causes", code: "block-count", note: /6 causes are more than the 5 .* Group them/ },
  ],
  [
    "only contributing causes",
    {
      causes: Array.from({ length: 3 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        evidence: "Seen in the data",
        role: "contributing",
      })),
    },
    { field: "causes", code: "block-form", note: /Mark the cause that did most as main/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("cause-and-effect", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("cause-and-effect", {}).notes).toEqual([])
  expect(
    notedDraw("cause-and-effect", {
      causes: Array.from({ length: 12 }, (_, at) => ({
        name: `Item ${String(at + 1)}`,
        evidence: "Seen in the data",
        role: "main",
      })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
