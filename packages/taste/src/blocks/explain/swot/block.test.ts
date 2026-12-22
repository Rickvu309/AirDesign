import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const forms = blocks().find(({ name }) => name === "swot")!.forms

function drawn(props: object, look = "consulting", format = formats[0]!, w?: number) {
  const { theme } = style(look)!
  const variables = variablesOf(theme, format.size)
  const tree = block("swot", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const fold = grown.doom
  const [root] = doom.resolveSlide(fold, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => fold.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name")
  const layers = (node: doom.Resolved): readonly doom.Resolved[] => [node, ...node.children.flatMap(layers)]
  const layer = (name: string) => layers(root!).find((each) => nameOf(each) === name)
  return {
    root: root!,
    groups: layers(root!).find((each) => nameOf(each) === "Groups")!,
    layer,
    said: (name: string) => doom.propOf(stored(layer(name)!), "text")?.chars,
    nameOf,
    problems: doom.layoutProblems(fold, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object, w?: number) => {
  try {
    drawn(props, "consulting", formats[0], w)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`swot drew ${JSON.stringify(props)}`)
}

const titles = ["Strengths", "Weaknesses", "Opportunities", "Threats"]

describe("the SWOT", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} at the body origin, at its own width and at every form's minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        for (const { minimum } of forms)
          expect(drawn({}, id, format, minimum.w).problems, String(minimum.w)).toEqual([])
      })

  it("stays inside the slide's body at its own width and at every form's minimum in every style and format", () => {
    for (const format of formats)
      for (const { id, theme } of styles) {
        const body = Number(variablesOf(theme, format.size)["layout.region.body.h"])
        for (const w of [undefined, ...forms.map(({ minimum }) => minimum.w)])
          expect(drawn({}, id, format, w).root.box.h, `${id} ${format.name} ${String(w)}`).toBeLessThanOrEqual(body)
      }
  })

  it("sets smaller words rather than run past the body, and refuses points that pass it even then in the box it is placed in", () => {
    const { theme } = style("consulting")!
    const size = formats[0]!.size
    const body = Number(variablesOf(theme, size)["layout.region.body.h"])
    const points = (count: number) =>
      Array.from({ length: count }, (_, at) => `Finding ${String(at + 1)} that wraps in a narrow cell`).join("\n")
    const longer = { strengths: points(4), weaknesses: points(4) }
    const tree = block("swot", longer, { theme, size })
    expect((tree.props as { origin: { form?: string } }).origin.form).toBe("compact")
    expect(drawn(longer).root.box.h).toBeLessThanOrEqual(body)
    const narrow = refusal(longer, forms[1]!.minimum.w)
    expect(narrow).toMatchObject({ field: "box" })
    expect(narrow.message).toMatch(/a slide's body holds \d+ px\. .*own slide/)
    const six = { strengths: points(6), weaknesses: points(6), opportunities: points(6), threats: points(6) }
    expect(refusal(six)).toMatchObject({ field: "box" })
  })

  it("lays the four groups out two by two in S-W-O-T order, helpful on the left and internal on top", () => {
    const { groups, nameOf } = drawn({})
    expect(groups.children.map(nameOf)).toEqual(titles)
    const [strengths, weaknesses, opportunities, threats] = groups.children.map(({ box }) => box)
    expect(strengths!.y).toBe(weaknesses!.y)
    expect(opportunities!.y).toBe(threats!.y)
    expect(strengths!.x).toBe(opportunities!.x)
    expect(weaknesses!.x).toBe(threats!.x)
    expect(weaknesses!.x).toBeGreaterThan(strengths!.x)
    expect(opportunities!.y).toBeGreaterThan(strengths!.y)
  })

  it("keeps the two cells of a row at one height, the four title bands at one height and a row's points on one baseline", () => {
    for (const format of formats)
      for (const { id } of styles)
        for (const w of [undefined, ...forms.map(({ minimum }) => minimum.w)]) {
          const { groups, layer } = drawn({}, id, format, w)
          const where = `${id} ${format.name} ${String(w)}`
          const rows = groups.children.map(({ box }) => box.h)
          expect([rows[0], rows[2]], where).toEqual([rows[1], rows[3]])
          const bands = titles.map((title) => layer(`${title} title`)!.box.h)
          expect(new Set(bands.map(Math.round)).size, `${where} bands`).toBe(1)
          const tops = titles.map((title) => {
            const cell = layer(title)!
            const content = cell.children[1]!
            return cell.box.y + content.box.y + content.children[0]!.box.y
          })
          expect([tops[0], tops[2]], `${where} baselines`).toEqual([tops[1], tops[3]])
        }
  })

  it("names its subject above the grid, and leaves it to the deck when the subject is empty", () => {
    const { layer, said, root, nameOf } = drawn({})
    expect(said("Subject")).toBe("Westport Haulage, FY26")
    expect(layer("Subject")!.box.y).toBeLessThan(layer("Groups")!.box.y)
    expect(root.children.map(nameOf)).toEqual(["Subject", "Groups"])
    const alone = drawn({ subject: "" })
    expect(alone.root.children.map(alone.nameOf)).toEqual(["Groups"])
  })

  it("writes one point a line as a bullet list, and an explicit none in a group with nothing in it", () => {
    const { said, layer } = drawn({ strengths: "Own fleet, average age three years\nOn-time delivery 92%" })
    expect(said("Strengths points")).toBe("Own fleet, average age three years\nOn-time delivery 92%")
    expect(layer("Strengths points")!.text?.lines.length).toBeGreaterThanOrEqual(2)
    const empty = drawn({ threats: "" })
    expect(empty.said("Threats none")).toBe("None identified")
    expect(empty.layer("Threats")).toBeDefined()
    expect(empty.layer("Threats points")).toBeUndefined()
    const two = drawn({
      weaknesses: "",
      opportunities: "",
      strengths: "Lowest cost per mile",
      threats: "Diesel up 18%",
    })
    expect(two.groups.children.map(two.nameOf)).toEqual(titles)
    expect(titles.map((title) => two.said(`${title} title`))).toEqual(titles)
    expect(two.problems).toEqual([])
  })

  it("sets smaller words in a box too narrow for the regular form", () => {
    const { theme } = style("consulting")!
    const formIn = (room?: { readonly w: number }) =>
      (
        block("swot", {}, { theme, size: formats[0]!.size, ...(room === undefined ? {} : { room }) }).props as {
          origin: { form?: string }
        }
      ).origin.form
    expect(formIn()).toBeUndefined()
    expect(formIn({ w: forms[1]!.minimum.w })).toBe("compact")
  })
})

it.each([
  [
    "a seventh point in a group",
    { opportunities: "One\nTwo\nThree\nFour\nFive\nSix\nSeven", threats: "One", strengths: "One", weaknesses: "One" },
    {
      field: "opportunities",
      code: "block-count",
      note: /7 points are more than the 6 .* give opportunities its own slide/,
    },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("swot", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("swot", {}).notes).toEqual([])
  expect(
    notedDraw("swot", { threats: Array.from({ length: 12 }, (_, at) => `Point ${String(at)}`).join("\n") }).refused,
  ).toMatch(/^box: .*px/)
})
