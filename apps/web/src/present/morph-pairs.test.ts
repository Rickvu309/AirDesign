import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { morphPairs } from "./morph-pairs"
import { testTheme } from "@airdesign/doom/testing"
import { block, formats, styles } from "@airdesign/taste"
import { loadBlocks } from "@airdesign/taste/browser"

const box = { box: { x: 0, y: 0, w: 10, h: 10, rotation: 0, flipH: false, flipV: false } }

it("pairs layers that share a name, in order, and skips a layer with no name", () => {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: [
          { type: "shape", name: "Title", props: box },
          { type: "shape", props: box },
          { type: "shape", name: "Item", props: box },
          { type: "shape", name: "Item", props: box },
        ],
      },
      {
        children: [
          { type: "shape", name: "Item", props: box },
          { type: "shape", name: "Title", props: box },
          { type: "shape", name: "Item", props: box },
          { type: "shape", name: "Only here", props: box },
        ],
      },
    ],
  })
  const [from, to] = grown.slides
  const left = doom.childrenOf(grown.doom, from!)
  const right = doom.childrenOf(grown.doom, to!)
  expect(morphPairs(grown.doom, from, to)).toEqual([
    [left[0]!.id, right[1]!.id],
    [left[2]!.id, right[0]!.id],
    [left[3]!.id, right[2]!.id],
  ])
})

it("pairs a figure's own layers by name, so a step to another pose moves each part", () => {
  const deck = { theme: styles[0]!.theme, size: formats[0]!.size }
  const machine = {
    title: "",
    subtitle: "",
    groups: [{ name: "top", apart: [0, 0, 40] }],
    parts: [
      { name: "Base", kind: "box", tone: "base", at: [0, 0, 0], size: [60, 40, 10] },
      { name: "Lid", group: "top", kind: "box", tone: "lit", at: [0, 0, 10], size: [60, 40, 6] },
      { name: "Knob", group: "top", kind: "cylinder", tone: "subject", at: [30, 20, 16], radius: 6, height: 6 },
    ],
  }
  const assembled = block("figure", machine, deck)
  const apart = block("figure", { ...machine, pose: { apart: 1 } }, deck)
  const grown = doom.doomFromTree({
    ...deck,
    slides: [{ children: [{ ...assembled, name: "Vise" }] }, { children: [{ ...apart, name: "Vise" }] }],
  })
  const [from, to] = grown.slides
  const pairs = morphPairs(grown.doom, from, to)
  const nameOf = (id: string) => doom.propOf(grown.doom.nodes.get(id as doom.NodeId), "name")
  expect(pairs.length).toBeGreaterThan(10)
  expect(pairs.map(([id]) => nameOf(id))).toContain("Lid edge")
  expect(pairs.every(([left, right]) => nameOf(left) === nameOf(right))).toBe(true)
  expect(pairs.map(([id]) => nameOf(id))).not.toContain("Vise")
})

const motor = {
  title: "",
  subtitle: "",
  studio: { materials: [{ name: "Steel", finish: "steel" }] },
  groups: [{ name: "Spin" }],
  parts: [
    { name: "Housing", material: "Steel", at: [0, 0, 0], shape: { kind: "sphere", radius: 4, segments: 12 } },
    {
      name: "Rotor",
      material: "Steel",
      group: "Spin",
      at: [0, 9, 0],
      shape: { kind: "sphere", radius: 2, segments: 12 },
    },
  ],
}

function stepped(first: doom.Props["origin"]["props"], second: doom.Props["origin"]["props"]) {
  const figure = (props: doom.Props["origin"]["props"]) => ({
    type: "frame" as const,
    name: "Motor",
    props: { ...box, origin: { block: "figure", props } },
    children: [
      {
        type: "frame" as const,
        name: "Figure",
        props: box,
        children: [{ type: "shape" as const, name: "Model", props: box }],
      },
    ],
  })
  const grown = doom.doomFromTree({
    theme: styles[0]!.theme,
    size: formats[0]!.size,
    slides: [{ children: [figure(first)] }, { children: [figure(second)] }],
  })
  const [from, to] = grown.slides
  const nameOf = (id: string) => doom.propOf(grown.doom.nodes.get(id as doom.NodeId), "name")
  return { pairs: morphPairs(grown.doom, from, to), nameOf }
}

it("moves a 3D model through its in-between poses when the next slide shows the same model", async () => {
  await loadBlocks(["figure"])
  const pulled = { ...motor, pose: { apart: 0, parts: [{ on: "Spin", offset: [0, 30, 0] }] } }
  const { pairs, nameOf } = stepped(motor, { ...pulled, camera: { azimuth: 40, elevation: 30 } })
  const turning = pairs.filter((pair) => pair.length === 3)
  expect(turning.map(([from, to]) => [nameOf(from), nameOf(to)])).toEqual([["Model", "Model"]])
  const sketch = turning[0]![2]!.sketch(0.5, { w: 240, h: 160 })
  expect(sketch?.camera.azimuth).toBeGreaterThan(-40)
  expect(sketch?.camera.azimuth).toBeLessThan(40)
})

it("cuts between two different models instead of moving one into the other", async () => {
  await loadBlocks(["figure"])
  const other = { ...motor, parts: [{ ...motor.parts[0]!, name: "Fan" }, motor.parts[1]!] }
  const { pairs } = stepped(motor, other)
  expect(pairs.some((pair) => pair.length === 3)).toBe(false)
})
