import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Drawn = { readonly name: string; readonly box: Box; readonly node: doom.Node }

function drawn(props: object, theme = styles.find(({ id }) => id === "consulting")!.theme, room = size) {
  const grown = doom.doomFromTree({
    theme,
    size: room,
    slides: [{ children: [block("phases", props, { theme, size: room })] }],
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
  return {
    at: (name: string) => one(name).box,
    has: (name: string) => layers.some((layer) => layer.name === name),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars,
    size: (name: string) => doom.propOf(one(name).node, "text")!.style,
    shape: (name: string) => doom.propOf(one(name).node, "geometry"),
    fill: (name: string) => doom.propOf(one(name).node, "fills")?.[0],
    lists: (name: string) => doom.propOf(one(name).node, "text")!.paras.map(({ list }) => list),
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const programme = {
  phases: [
    { name: "Pilot in the Nordics", dates: "Q1–Q2 2027", activities: "Open 40 stores\nWrite the playbook" },
    { name: "Open in Benelux", dates: "Q3 2027", activities: "Sign the two agencies\nPrice the first leases" },
    { name: "Enter Germany", dates: "Q4 2027", activities: "Take the decision to the board" },
  ],
  focus: "Open in Benelux",
}

const refusal = (props: object) => {
  try {
    block("phases", props, { theme: styles[0]!.theme, size })
  } catch (error) {
    return error as { field: string; message: string }
  }
  throw new Error("phases drew the block")
}

const nameAt = (at: number) => programme.phases[at - 1]!.name

const named = (count: number, name: (at: number) => string) =>
  Array.from({ length: count }, (_, at) => ({ name: name(at), dates: "", activities: "Do the work" }))

describe("the phases block", () => {
  it("numbers each phase's activities as steps in order, and bullets them when their order does not matter", () => {
    expect(drawn({}).lists("Activities: Enter Germany")).toEqual(["number", "number", "number"])
    expect(drawn(programme).lists(`Activities: ${nameAt(1)}`)).toEqual(["number", "number"])
    expect(drawn({ ...programme, marker: "bullet" }).lists(`Activities: ${nameAt(1)}`)).toEqual(["bullet", "bullet"])
  })

  it("runs the phases left to right, each with its own activities under its own chevron", () => {
    const map = drawn(programme)
    expect([1, 2, 3].map((at) => map.text(`Phase: ${nameAt(at)}`))).toEqual([
      "Pilot in the Nordics",
      "Open in Benelux",
      "Enter Germany",
    ])
    expect(map.at("Phase: Open in Benelux").x).toBeGreaterThan(map.at("Phase: Pilot in the Nordics").x)
    expect(map.at("Phase: Enter Germany").x).toBeGreaterThan(map.at("Phase: Open in Benelux").x)
    for (const at of [1, 2, 3]) {
      const chevron = map.at(`Phase: ${nameAt(at)}`)
      const activities = map.at(`Activities: ${nameAt(at)}`)
      expect(activities.y, `Activities: ${nameAt(at)}`).toBeGreaterThanOrEqual(chevron.y + chevron.h)
      expect(activities.x, `Activities: ${nameAt(at)}`).toBeGreaterThanOrEqual(chevron.x)
      expect(activities.x + activities.w, `Activities: ${nameAt(at)}`).toBeLessThanOrEqual(chevron.x + chevron.w + 0.01)
    }
    expect(map.problems()).toEqual([])
  })

  it("keeps the band whole and every chevron arrow-shaped on a 4:3 slide in every style", () => {
    expect(drawn(programme, styles[0]!.theme, formats[1]!.size).problems()).toEqual([])
    for (const { theme } of styles)
      for (const format of formats) {
        const narrow = drawn(programme, theme, format.size)
        expect(narrow.at("Phase: Pilot in the Nordics").w / narrow.at("Phase: Pilot in the Nordics").h).toBeGreaterThan(
          3.58,
        )
      }
  })

  it("draws every chevron the same width and height, the first one flat and the rest notched", () => {
    const map = drawn(programme)
    const boxes = [1, 2, 3].map((at) => map.at(`Phase: ${nameAt(at)}`))
    expect(new Set(boxes.map(({ w }) => Math.round(w))).size).toBe(1)
    expect(new Set(boxes.map(({ h }) => Math.round(h))).size).toBe(1)
    expect(boxes[0]!.w / boxes[0]!.h).toBeGreaterThan(3.58)
    expect(boxes[0]!.w / boxes[0]!.h).toBeLessThan(5.9)
    expect(map.shape("Phase: Pilot in the Nordics")).toEqual({ kind: "preset", name: "homePlate" })
    expect(map.shape("Phase: Open in Benelux")).toEqual({ kind: "preset", name: "chevron" })
  })

  it("fills the phase the programme is in now, tints the phases behind it and leaves the later ones plain", () => {
    const map = drawn(programme)
    expect(map.fill("Phase: Open in Benelux")).toEqual({ kind: "solid", color: { var: "accent1" } })
    expect(map.fill("Phase: Pilot in the Nordics")).toMatchObject({ color: { var: "accent1" } })
    expect((map.fill("Phase: Pilot in the Nordics") as { opacity?: number }).opacity).toBeLessThan(1)
    expect(map.fill("Phase: Enter Germany")).toEqual({ kind: "solid", color: { var: "background2" } })
    expect([1, 2, 3].map((at) => map.text(`Standing: ${nameAt(at)}`))).toEqual([
      "Done, Q1–Q2 2027",
      "Now, Q3 2027",
      "Later, Q4 2027",
    ])
    const quiet = drawn({ ...programme, focus: "" })
    for (const at of [1, 2, 3])
      expect(quiet.fill(`Phase: ${nameAt(at)}`)).toMatchObject({ color: { var: "background2" } })
    expect(quiet.text("Standing: Pilot in the Nordics")).toBe("Q1–Q2 2027")
  })

  it("sets the activities smaller than the phase name in every style", () => {
    for (const { id, theme } of styles) {
      const map = drawn(programme, theme)
      const sizeOf = (style: string) => theme.textStyles[style as "body2"].size
      expect([map.size("Phase: Pilot in the Nordics"), map.size("Activities: Pilot in the Nordics")], id).toEqual([
        "body2",
        "caption",
      ])
      const ratio =
        sizeOf(map.size("Activities: Pilot in the Nordics")) / sizeOf(map.size("Phase: Pilot in the Nordics"))
      expect(ratio, id).toBeGreaterThanOrEqual(0.82)
      expect(ratio, id).toBeLessThanOrEqual(0.89)
    }
  })

  it("prints no stand-in for a phase with no activities or a missing date beside dated phases", () => {
    const map = drawn({
      phases: [
        { name: "Pilot in the Nordics", dates: "Q1–Q2 2027", activities: "Open 40 stores" },
        { name: "Open in Benelux", dates: "", activities: "Sign the two agencies" },
        { name: "Enter Germany", dates: "Q4 2027", activities: "" },
      ],
      focus: "Open in Benelux",
    })
    expect(map.has("Activities: Enter Germany")).toBe(false)
    expect(map.text("Standing: Open in Benelux")).toBe("Now")
    const undated = drawn({ phases: named(3, (at) => `Phase ${String(at + 1)}`), focus: "" })
    expect(undated.has("Standing: Phase 1")).toBe(false)
  })

  it("keeps a two-line name inside its chevron and refuses a name that needs a third line", () => {
    const map = drawn({
      ...programme,
      phases: [
        { name: "Pilot in the Nordic region", dates: "", activities: "Work" },
        ...programme.phases.slice(1).map((phase) => ({ ...phase, dates: "" })),
      ],
      focus: "",
    })
    expect(map.problems()).toEqual([])
    const long = refusal({
      phases: named(
        3,
        (at) => `Design and agree the new operating model for every region and channel ${String(at + 1)}`,
      ),
      focus: "",
    })
    expect(long.field).toBe("phases")
    expect(long.message).toContain("Design and agree")
    expect(long.message).toContain("which holds 2")
  })

  it("refuses more phases than a row of chevrons holds, and more than ten outright", () => {
    const crowded = refusal({ phases: named(8, (at) => `Stage ${String(at + 1)}`), focus: "" })
    expect(crowded.field).toBe("phases")
    expect(crowded.message).toContain("8 phases")
    expect(crowded.message).toContain("three to five")
    const eleven = refusal({ phases: named(11, (at) => `Stage ${String(at + 1)}`), focus: "" })
    expect(eleven.field).toBe("phases")
    expect(eleven.message).toContain("10")
    expect(refusal({ ...programme, focus: "Open in Germany" }).field).toBe("focus")
    expect(refusal({ phases: named(3, () => "Same phase"), focus: "" }).message).toContain("Same phase")
  })

  it("notes one or two phases and draws them", () => {
    expect(drawnNotes("phases", programme)).toMatchObject({ notes: [], problems: [] })
    for (const [count, said] of [
      [1, "One phase makes"],
      [2, "2 phases make"],
    ] as const)
      expect(
        drawnNotes("phases", { phases: named(count, (at) => `Stage ${String(at + 1)}`), focus: "" }),
      ).toMatchObject({
        notes: [{ field: "phases", code: "block-count", note: expect.stringContaining(said) }],
        problems: [],
      })
  })
})
