import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { samplePictures } from "../../../testing/sample-pictures.js"
import { notesOf } from "../../../tree/index.js"

const estimate = doom.measureWith({})
const photo = samplePictures["salt-marsh.jpg"]
const credit = "Photo: Z3lvs, CC0, via Wikimedia Commons"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function placed(tree: doom.TreeNode, room: { readonly w?: number }): doom.TreeNode {
  const props = tree.props as Exclude<doom.TreeNode["props"], undefined | ((...args: never[]) => unknown)>
  return { ...tree, props: { ...props, box: { ...props.box!, ...room } } }
}

function drawn(props: object, style = "consulting", room: { readonly w?: number } = {}) {
  const { theme } = styles.find(({ id }) => id === style)!
  const { size } = formats[0]!
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [placed(block("number-with-picture", props, { theme, size, room }), room)] }],
  })
  const layers: { readonly name: string; readonly box: Box; readonly node: doom.Node; readonly size?: number }[] = []
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const size = node.text?.lines.flatMap((line) => line.runs).find((run) => run.text.trim() !== "")?.size
      layers.push({
        name: doom.propOf(stored, "name") ?? "",
        box,
        node: stored,
        ...(size === undefined ? {} : { size }),
      })
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const one = (name: string) => {
    const found = layers.filter((layer) => layer.name === name)
    expect(found, name).toHaveLength(1)
    return found[0]!
  }
  return {
    at: (name: string) => one(name).box,
    size: (name: string) => one(name).size,
    has: (name: string) => layers.some((layer) => layer.name === name),
    text: (name: string) => doom.propOf(one(name).node, "text")!.chars,
    fill: (name: string) => doom.propOf(one(name).node, "fills")?.[0],
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const right = (box: Box) => box.x + box.w
const bottom = (box: Box) => box.y + box.h
const only = "of our shoreline is now held by restored salt marsh, up from"

describe("the number with picture block", () => {
  it.each(styles.map(({ id }) => id))("sets the figure beside the picture, clear of it, in %s", (style) => {
    const map = drawn({ picture: photo, credit }, style)
    const picture = map.at("Picture")
    expect(map.fill("Picture")).toMatchObject({ kind: "image", asset: photo })
    for (const name of [`Figure: ${only}`, `Label: ${only}`, "Credit"])
      expect(map.at(name).x).toBeGreaterThan(right(picture))
    expect(map.at(`Figure: ${only}`).y).toBeGreaterThanOrEqual(picture.y)
    expect(bottom(map.at("Credit"))).toBeLessThanOrEqual(bottom(picture) + 0.01)
    expect(map.problems()).toEqual([])
  })

  it("reads the figure before its label: larger, and directly above it", () => {
    const map = drawn({ picture: photo })
    expect(map.size(`Figure: ${only}`)).toBeGreaterThan(2 * map.size(`Label: ${only}`)!)
    expect(map.at(`Label: ${only}`).y).toBeGreaterThanOrEqual(bottom(map.at(`Figure: ${only}`)))
    expect(map.at(`Label: ${only}`).y - bottom(map.at(`Figure: ${only}`))).toBeLessThan(map.size(`Label: ${only}`)!)
    expect(map.text(`Figure: ${only}`)).toBe("38%")
  })

  it("credits no one until the person or agent names who took the picture", () => {
    expect(drawn({ picture: photo }).has("Credit")).toBe(false)
  })

  it("stacks a second figure under the first beside the one picture, and drops an empty credit", () => {
    const map = drawn({
      picture: photo,
      credit: "",
      figures: [
        { figure: "62%", label: "of boxes now move by straddle carrier" },
        { figure: "19 min", label: "average truck turn time, down from 34" },
      ],
    })
    const [carriers, turns] = ["of boxes now move by straddle carrier", "average truck turn time, down from 34"]
    expect(map.at(`Figure: ${turns}`).y).toBeGreaterThan(bottom(map.at(`Label: ${carriers}`)))
    expect(map.at(`Figure: ${turns}`).x).toBeCloseTo(map.at(`Figure: ${carriers}`).x)
    expect(map.has("Credit")).toBe(false)
    expect(map.problems()).toEqual([])
  })

  it.each(styles.map(({ id }) => id))("keeps every word inside the block at its minimum width in %s", (style) => {
    const map = drawn({ picture: photo, credit }, style, { w: 640 })
    const whole = map.at("Number with picture")
    expect(whole.w).toBe(640)
    for (const name of [`Figure: ${only}`, `Label: ${only}`, "Credit"])
      expect(bottom(map.at(name))).toBeLessThanOrEqual(bottom(whole) + 0.01)
    expect(map.at(`Figure: ${only}`).y).toBeGreaterThanOrEqual(whole.y)
    expect(bottom(map.at(`Label: ${only}`))).toBeLessThanOrEqual(map.at("Credit").y)
    expect(map.at("Picture").h).toBeCloseTo(whole.h)
    expect(map.problems()).toEqual([])
  })

  it("notes three figures or more, draws what fits beside the picture, and refuses the rest by height", () => {
    const figures = (count: number) =>
      Array.from({ length: count }, (_, at) => ({ figure: "62%", label: `of boxes ${String(at + 1)}` }))
    expect(notesOf(() => drawn({ figures: figures(2) }))).toEqual([])
    for (const count of [3, 4]) {
      let map: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (map = drawn({ figures: figures(count) })))).toEqual([
        { field: "figures", code: "block-count", note: expect.stringContaining("stat-strip") },
      ])
      expect(map!.problems(), String(count)).toEqual([])
    }
    expect(() => drawn({ figures: figures(6) })).toThrow(/needs \d+ px of height/)
  })
})
