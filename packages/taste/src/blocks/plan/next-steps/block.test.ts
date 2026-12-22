import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { measures } from "../../../testing/measures/index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "next-steps")!.minimum.w

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("next-steps", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at =
    w === undefined
      ? { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
      : { x: 0, y: 0 }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const [root] = doom.resolveSlide(fold, grown.slides[0]!, estimate)
  const problems = doom.layoutProblems(fold, grown.slides, estimate, problemRules)
  const nameOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "name") ?? ""
  const wordsOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "text")?.chars ?? ""
  const named = (node: doom.Resolved, name: string) => node.children.find((child) => nameOf(child) === name)
  const flat = (node: doom.Resolved): readonly doom.Resolved[] => [node, ...node.children.flatMap(flat)]
  return { root: root!, nameOf, wordsOf, named, flat, problems }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`next-steps drew ${JSON.stringify(props)}`)
}

const step = (over: object = {}) => ({
  step: "Sign the agencies",
  owner: "Jonas",
  date: "15 Jan 2027",
  party: "",
  ...over,
})
const many = (count: number) =>
  Array.from({ length: count }, (_, at) => step({ step: `Sign agency ${String(at + 1)}` }))

describe("next steps", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and inside the body at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        const narrowest = drawn({}, id, format, least)
        expect(narrowest.problems).toEqual([])
        expect(narrowest.root.box.h).toBeLessThanOrEqual(
          Number(variablesOf(style(id)!.theme, format.size)["layout.region.body.h"]),
        )
      })

  it("numbers each step and puts the owner and the date beside it", () => {
    const { root, nameOf, wordsOf, named } = drawn({})
    expect(root.children.map(nameOf)).toEqual(["Heading", "Steps"])
    expect(wordsOf(named(root, "Heading")!)).toBe("Five steps set up the Benelux launch by\u00a0March")
    const list = named(root, "Steps")!
    expect(list.children.map(nameOf)).toEqual([
      "Step: Sign the two Benelux staffing agencies",
      "Step: Size demand by city and income band",
      "Step: Price the first ten store leases",
      "Step: Bring the launch plan to the board",
      "Step: Appoint the Benelux country manager",
    ])
    const first = list.children[0]!
    expect(first.children.map(nameOf)).toEqual(["Marker", "Words", "Meta"])
    expect(wordsOf(named(first, "Marker")!)).toBe("1")
    expect(wordsOf(named(named(first, "Words")!, "Action")!)).toBe("Sign the two Benelux staffing agencies")
    expect((named(first, "Meta")!.children ?? []).map(wordsOf)).toEqual(["Jonas", "15 Jan 2027"])
    const row = list.children[1]!
    const meta = named(row, "Meta")!
    expect(meta.box.x + meta.box.w).toBeCloseTo(row.box.w, 0)
  })

  it("sets each step's owner and date on the first baseline of its action, in every style and format", () => {
    const firstLine = (node: doom.Resolved, top: number) => {
      const line = node.text!.lines[0]!
      const [run] = line.runs
      return { middle: top + node.box.y + line.y + line.h / 2, size: run!.size, font: run!.font }
    }
    for (const format of formats)
      for (const { id } of styles) {
        const { root, named } = drawn({}, id, format)
        for (const row of named(root, "Steps")!.children) {
          const words = named(row, "Words")!
          const meta = named(row, "Meta")!
          const action = firstLine(named(words, "Action")!, row.box.y + words.box.y)
          for (const said of ["Owner", "Date"].filter((name) => named(meta, name) !== undefined)) {
            const beside = firstLine(named(meta, said)!, row.box.y + meta.box.y)
            expect({ size: beside.size, font: beside.font }, `${said} ${id} ${format.name}`).toEqual({
              size: action.size,
              font: action.font,
            })
            expect(beside.middle, `${said} ${id} ${format.name}`).toBeCloseTo(action.middle, 1)
          }
        }
      }
  })

  it("prints no stand-in for an owner or a date that is empty, and no owner or date at all when no step has one", () => {
    const meta = (steps: readonly object[]) => {
      const { root, named, nameOf, wordsOf } = drawn({ steps })
      return named(root, "Steps")!.children.map((each) =>
        (named(each, "Meta")?.children ?? []).map((child) => `${nameOf(child)}: ${wordsOf(child)}`),
      )
    }
    expect(meta([step({ owner: "", date: "" }), step({ step: "Brief the board", owner: "", date: "" })])).toEqual([
      [],
      [],
    ])
    expect(meta([step({ owner: "" }), step({ step: "Brief the board", date: "" })])).toEqual([
      ["Date: 15 Jan 2027"],
      ["Owner: Jonas"],
    ])
  })

  it("reads the lines under a step as its sub-points, one level deep", () => {
    const { root, nameOf, wordsOf, named } = drawn({
      steps: [step({ step: "Size demand by city\nStart with the pilot's basket data\nShare the model with finance" })],
    })
    const words = named(named(named(root, "Steps")!, "Step: Size demand by city")!, "Words")!
    expect(words.children.map(nameOf)).toEqual([
      "Action",
      "Point: Start with the pilot's basket data",
      "Point: Share the model with finance",
    ])
    expect(words.children.map(wordsOf)).toEqual([
      "Size demand by city",
      "Start with the pilot's basket data",
      "Share the model with finance",
    ])
  })

  it("sets a step's sub-points quieter than the step, in the muted text colour", () => {
    const { theme } = style("consulting")!
    const { root, named } = drawn({
      steps: [step({ step: "Size demand by city\nStart with the pilot's basket data" })],
    })
    const words = named(named(named(root, "Steps")!, "Step: Size demand by city")!, "Words")!
    const [action, point] = words.children.map((child) => child.text!.lines[0]!.runs[0]!.color)
    expect(point).toBe(doom.resolveColor({ var: "text2" }, theme))
    expect(point).not.toBe(action)
  })

  it("groups the steps of each party under that party's name, in the order given", () => {
    const { root, nameOf, wordsOf, named } = drawn({
      steps: [
        step({ party: "Our team" }),
        step({ step: "Price the leases", party: "Our team" }),
        step({ step: "Approve the budget", party: "The retailer" }),
      ],
    })
    const parties = root.children.filter((child) => nameOf(child) !== "Heading")
    expect(parties.map(nameOf)).toEqual(["Party: Our team", "Party: The retailer"])
    expect(parties.map((party) => wordsOf(named(party, "Name")!))).toEqual(["Our team", "The retailer"])
    expect(parties.map((party) => party.children.map(nameOf))).toEqual([
      ["Name", "Step: Sign the agencies", "Step: Price the leases"],
      ["Name", "Step: Approve the budget"],
    ])
  })

  it("refuses a step with no party beside parties, and an empty step", () => {
    expect(refusal({ steps: [step({ party: "Us" }), step({ party: "" })] }).message).toContain(
      "name the party of every step",
    )
    expect(refusal({ steps: [step({ step: "  " })] }).message).toContain("verb first")
  })

  it("notes a party listed in two places and an eighth step, draws them, and refuses more than a slide's body holds", () => {
    const split = [step({ party: "Us" }), step({ party: "Them" }), step({ party: "Us" })]
    expect(drawnNotes("next-steps", { steps: split })).toMatchObject({
      notes: [{ field: "steps", code: "block-form", note: expect.stringContaining('"Us"') }],
      problems: [],
    })
    expect(drawnNotes("next-steps", { steps: many(7) })).toMatchObject({ notes: [], problems: [] })
    expect(drawnNotes("next-steps", { steps: many(8) })).toMatchObject({
      notes: [{ field: "steps", code: "block-count", note: expect.stringContaining("plan table") }],
      problems: [],
    })
    expect(refusal({ steps: many(12) })).toMatchObject({ field: "box" })
  })

  it("notes a step past thirty words and draws it", () => {
    const long = drawnNotes("next-steps", {
      steps: [
        step({
          step: "Sign the two Benelux staffing agencies and the Antwerp hub lease, then brief the store teams in Rotterdam, Ghent, Utrecht and Eindhoven on the opening plan, the hiring timetable for the first forty stores, the pay bands agreed with the works council and the handover to the country manager once the first ten stores are trading",
        }),
      ],
    })
    expect(long).toMatchObject({
      notes: [{ field: "steps", code: "block-words", note: expect.stringContaining("split it into two steps") }],
      problems: [],
    })
  })

  it("measures three to six steps and step text from 25 to 45 px in every style and format", () => {
    for (const { theme, id } of styles)
      for (const format of formats) {
        const layers = layersOf("next-steps", theme, format)
        const count = measures["next-steps"]!["next-steps-count"]!(layers, format.size)
        const size = measures["next-steps"]!["next-steps-size"]!(layers, format.size)
        expect(count, `${id} ${format.name}`).toEqual([5])
        expect(size.length, `${id} ${format.name}`).toBe(5)
        for (const each of size) expect(each, `${id} ${format.name}`).toBeGreaterThanOrEqual(25)
        for (const each of size) expect(each, `${id} ${format.name}`).toBeLessThanOrEqual(45)
      }
  })
})
