import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles, variablesOf } from "../../../index.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "contact")!.minimum.w
const [wide, standard] = formats as [(typeof formats)[number], (typeof formats)[number]]
const photo = "c".repeat(64)

const team = [
  { name: "Maya Chen", role: "Engagement partner", phone: "+44 20 7946 0321", email: "maya@fathom.example" },
  { name: "Sam Okafor", role: "Operations lead", phone: "+44 20 7946 0784", email: "sam@fathom.example" },
  { name: "Lena Berg", role: "Finance lead", phone: "+44 20 7946 0562", email: "lena@fathom.example" },
  { name: "Ravi Shah", role: "Data lead", phone: "+44 20 7946 0137", email: "ravi@fathom.example" },
  { name: "Ana Silva", role: "Risk lead", phone: "+44 20 7946 0915", email: "ana@fathom.example" },
  { name: "Joe Park", role: "Design lead", phone: "+44 20 7946 0248", email: "joe@fathom.example" },
  { name: "Ines Roy", role: "Legal lead", phone: "+44 20 7946 0473", email: "ines@fathom.example" },
]

function drawn(props: object, look = "neutral", format = wide, w?: number) {
  const { theme } = style(look)!
  const tree = block("contact", props, { theme, size: format.size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const layers = new Map<
    string,
    { readonly box: doom.Box; readonly resolved: doom.Resolved; readonly stored: doom.Node }
  >()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const placedBox = { ...node.box, x: at.x + node.box.x, y: at.y + node.box.y }
      layers.set(doom.propOf(stored, "name") ?? "", { box: placedBox, resolved: node, stored })
      walk(node.children, placedBox)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const variables = variablesOf(theme, format.size)
  return { layers, variables, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const refusal = (props: object, format = wide) => {
  try {
    drawn(props, "neutral", format)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`contact drew ${JSON.stringify(props)}`)
}

const childNames = (layer: { readonly resolved: doom.Resolved } | undefined, all: ReturnType<typeof drawn>["layers"]) =>
  layer!.resolved.children.map((child) => [...all].find(([, each]) => each.resolved === child)![0])

describe("the contact block", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own width and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, least).problems).toEqual([])
      })

  it("gives every person the same parts in the same order: face, then name over role, then phone over email", () => {
    const { layers } = drawn({})
    for (const person of ["Person: Maya Chen", "Person: Sam Okafor", "Person: Lena Berg"]) {
      expect(childNames(layers.get(person), layers)).toEqual([`${person} face`, `${person} words`])
      expect(childNames(layers.get(`${person} who`), layers)).toEqual([`${person} name`, `${person} role`])
      expect(childNames(layers.get(`${person} reach`), layers)).toEqual([`${person} line 1`, `${person} line 2`])
    }
    const text = (name: string) => doom.propOf(layers.get(name)!.stored, "text")!.chars
    expect([
      text("Person: Sam Okafor name"),
      text("Person: Sam Okafor line 1"),
      text("Person: Sam Okafor line 2"),
    ]).toEqual(["Sam Okafor", "+44 20 7946 0784", "sam@fathom.example"])
  })

  it("drops a missing phone or email for that person only, keeping the order of the rest", () => {
    const [first, second, third] = team
    const { email: _, ...unwritten } = third!
    const { layers } = drawn({ people: [first, { ...second, phone: "" }, unwritten] })
    const text = (name: string) => doom.propOf(layers.get(name)!.stored, "text")!.chars
    expect(childNames(layers.get("Person: Maya Chen reach"), layers)).toHaveLength(2)
    expect(childNames(layers.get("Person: Sam Okafor reach"), layers)).toEqual(["Person: Sam Okafor line 1"])
    expect(text("Person: Sam Okafor line 1")).toBe("sam@fathom.example")
    expect(text("Person: Lena Berg line 1")).toBe("+44 20 7946 0562")
  })

  it("gives every person a face of one size: their photo when given, a drawn bust otherwise", () => {
    const [first, ...rest] = team.slice(0, 3)
    const { layers, variables } = drawn({ people: [{ ...first, picture: photo }, ...rest] })
    const side = Number(variables["sizing.avatar.large"])
    const faces = ["Person: Maya Chen face", "Person: Sam Okafor face", "Person: Lena Berg face"].map((name) =>
      layers.get(name)!,
    )
    for (const face of faces) expect(face.box).toMatchObject({ w: side, h: side })
    expect(doom.propOf(faces[0]!.stored, "fills")?.[0]).toMatchObject({ kind: "image", asset: photo })
    expect(layers.has("Person: Sam Okafor face Body")).toBe(true)
    expect(doom.propOf(faces[1]!.stored, "text")).toBeUndefined()
  })

  it("sets each name no smaller than any other text in its card, at every face size", () => {
    const sizeOf = (layer: { readonly resolved: doom.Resolved } | undefined) =>
      layer!.resolved.text!.lines.flatMap((line) => line.runs).find((run) => run.text.trim() !== "")!.size
    for (const { id } of styles)
      for (const people of [team.slice(0, 3), team, [...team, ...team.slice(0, 5)]]) {
        const { layers } = drawn({ people }, id)
        const name = sizeOf(layers.get("Person: Maya Chen name"))
        for (const other of ["role", "line 1", "line 2"])
          expect(
            sizeOf(layers.get(`Person: Maya Chen ${other}`)),
            `${id} ${String(people.length)}`,
          ).toBeLessThanOrEqual(name)
      }
  })

  it("puts the face beside the words on a wide slide and above them in narrower columns", () => {
    const beside = drawn({}).layers
    expect(beside.get("Person: Maya Chen words")!.box.x).toBeGreaterThan(beside.get("Person: Maya Chen face")!.box.x)
    expect(beside.get("Person: Maya Chen words")!.box.y).toBe(beside.get("Person: Maya Chen face")!.box.y)
    const stacked = drawn({}, "neutral", standard).layers
    expect(stacked.get("Person: Maya Chen words")!.box.y).toBeGreaterThan(stacked.get("Person: Maya Chen face")!.box.y)
    expect(stacked.get("Person: Maya Chen words")!.box.x).toBe(stacked.get("Person: Maya Chen face")!.box.x)
  })

  it("puts one person in the first of three columns at the left, and seven to twelve in four columns with smaller faces for each added row", () => {
    const one = drawn({ people: team.slice(0, 1) })
    const body = Number(one.variables["layout.region.body.w"])
    const gap = Number(one.variables["gap.section"])
    expect(one.layers.get("Person: Maya Chen")!.box).toMatchObject({ x: 0, w: (body - 2 * gap) / 3 })
    const seven = drawn({ people: team })
    expect(seven.problems).toEqual([])
    expect(seven.layers.get("Person: Ravi Shah")!.box.w).toBeCloseTo((body - 3 * gap) / 4)
    expect(seven.layers.get("Person: Ana Silva")!.box.x).toBe(0)
    expect(seven.layers.get("Person: Maya Chen face")!.box.h).toBe(Number(seven.variables["sizing.avatar.medium"]))
    const twelve = drawn({ people: [...team, ...team.slice(0, 5)] })
    expect(twelve.problems).toEqual([])
    expect(twelve.layers.get("Person: Ana Silva 2")!.box.y).toBeGreaterThan(
      twelve.layers.get("Person: Maya Chen 2")!.box.y,
    )
    expect(twelve.layers.get("Person: Maya Chen face")!.box.h).toBe(Number(twelve.variables["sizing.avatar.small"]))
  })

  it("refuses a person with no name and people taller than the body", () => {
    const [first] = team
    expect(refusal({ people: [{ ...first, name: "" }] })).toMatchObject({ field: "people" })
    expect(refusal({ people: [...team, ...team.slice(0, 5)] }, standard)).toMatchObject({
      field: "box",
      message: expect.stringContaining("team address"),
    })
    expect(refusal({ people: Array.from({ length: 13 }, () => first) })).toMatchObject({ field: "box" })
  })

  it("notes more than twelve people and a person no one can reach, and draws them", () => {
    const people = Array.from({ length: 16 }, (_, at) => ({
      name: `Person ${String(at + 1)}`,
      email: "team@fathom.example",
    }))
    expect(noted("contact", { people })).toEqual(drawnWith(["people", "block-count", "16 people"]))
    expect(noted("contact", { people: [{ name: "Maya Chen", role: "Engagement partner" }] })).toEqual(
      drawnWith(["people.0", "block-form", "Maya Chen has no phone number"]),
    )
  })
})
