import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { formats, styles } from "../../../variables/index.js"
import { viseParts, viseScene } from "./sample.js"
import { pumpScene } from "./testing/pump.js"

const leastStep = 2.5

const lightness = (hex: doom.Hex) => {
  const [r, g, b] = doom.channels(hex).map((part) => {
    const value = part / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  const y = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (24389 / 27) * y
}

type Fill = { readonly kind: string; readonly color: doom.Color; readonly opacity?: number }

const over = (under: doom.Hex, fills: readonly Fill[], theme: doom.Theme) =>
  fills.reduce<doom.Hex>((below, { color, opacity = 1 }) => {
    const [a, b] = [doom.channels(below), doom.channels(doom.resolveColor(color, theme))]
    return `#${a
      .map((part, at) =>
        Math.round(part + (b[at]! - part) * opacity)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}` as doom.Hex
  }, under)

const looks = styles.flatMap(({ id, theme, variants }) =>
  [
    { name: id, theme },
    ...variants.map((variant) => ({ name: `${id} ${variant.name}`, theme: variant.theme })),
  ].flatMap((look) => formats.map((format) => ({ ...look, name: `${look.name}, ${format.name}`, size: format.size }))),
)

type Solid = { readonly name: string; readonly kind: string; readonly tone: string; readonly on?: string }
const round = new Set(["turned", "ball", "pipe"])
const machines = [
  { name: "vise", scene: viseScene, parts: viseParts as readonly Solid[] },
  { name: "hand pump", scene: pumpScene, parts: pumpScene.parts as unknown as readonly Solid[] },
]

function facesOf(
  { theme, size }: (typeof looks)[number],
  scene: object,
  parts: readonly Solid[],
  values?: doom.DeckValues,
) {
  const solids = parts.filter((part) => part.on === undefined)
  const ground = theme.colors.background as doom.Hex
  const layers: { readonly name: string; readonly fills: readonly Fill[] }[] = []
  const walk = (node: doom.TreeNode) => {
    const props = node.props as { readonly fills?: readonly Fill[] } | undefined
    if (node.name !== undefined && props?.fills !== undefined && props.fills.length > 0)
      layers.push({ name: node.name, fills: props.fills })
    node.children?.forEach(walk)
  }
  walk(block("figure", scene, { theme, size, values }))
  const named = (name: string, layer: string) => layer === name || layer.startsWith(`${name} (`)
  return solids.map((part) => {
    const body = layers.find((layer) => named(part.name, layer.name))
    const top = over(ground, body?.fills ?? [], theme)
    const shades = layers.filter((layer) => named(`${part.name} shade`, layer.name))
    const stacked = shades.map((_, at) =>
      over(
        top,
        shades.slice(0, at + 1).flatMap(({ fills }) => fills),
        theme,
      ),
    )
    const sides = round.has(part.kind) ? stacked.reverse() : shades.map((layer) => over(top, layer.fills, theme))
    return { name: part.name, lit: part.tone === "lit", ground, top, sides }
  })
}

describe("a figure's face tones", () => {
  it("shades a custom dark palette even on a light style", () => {
    const look = looks[0]!
    const { background, text } = look.theme.colors
    const theme = {
      ...look.theme,
      colors: { ...look.theme.colors, background: text, text: background },
    }
    const body = facesOf({ ...look, theme }, viseScene, viseParts as readonly Solid[]).find(
      ({ name }) => name === "Body",
    )!
    for (const side of body.sides) expect(lightness(body.top) - lightness(side)).toBeGreaterThan(leastStep)
  })

  it.each([0, 0.1, 2])("keeps faces distinct on dark slides with a finish of %s", (finish) => {
    const look = looks.find(({ name }) => name.startsWith("midnight,"))!
    const parts = facesOf(look, viseScene, viseParts as readonly Solid[], { "sizing.figure.finish.subject": finish })
    const jaw = parts.find(({ name }) => name === "Moving jaw")!
    expect(jaw.sides.length).toBeGreaterThan(0)
    for (const side of jaw.sides) expect(lightness(jaw.top) - lightness(side)).toBeGreaterThan(leastStep)
  })

  it("covers every style, variant and format", () => {
    expect(looks).toHaveLength(32)
  })

  for (const look of looks)
    it(`distinguishes the base, frame and moving parts even on their top faces in ${look.name}`, () => {
      const parts = facesOf(look, viseScene, viseParts as readonly Solid[])
      const tops = ["Bench plate", "Body", "Moving jaw"].map((name) =>
        lightness(parts.find((part) => part.name === name)!.top),
      )
      for (const [at, top] of tops.entries())
        for (const other of tops.slice(at + 1)) expect(Math.abs(top - other)).toBeGreaterThan(2 * leastStep)
    })

  it("draws a rounded housing even when the bevel consumes the inner corner", () => {
    const parts = [{ name: "Housing", kind: "box", tone: "lit", at: [0, 0, 0], size: [40, 30, 12], round: 2, bevel: 3 }]
    const [housing] = facesOf(looks[0]!, { parts, groups: [] }, parts)
    expect(housing!.sides.length).toBeGreaterThan(0)
  })

  for (const machine of machines)
    for (const look of looks)
      it(`lights every part of the ${machine.name} from above, each face a step from the next and from the ground, in ${look.name}`, () => {
        const parts = facesOf(look, machine.scene, machine.parts)
        expect(parts.filter(({ sides }) => sides.length >= 3).length).toBeGreaterThan(3)
        for (const { name: part, lit, ground, top, sides } of parts) {
          const ladder = [...sides, top].map(lightness)
          const steps = ladder.slice(1).map((tone, at) => tone - ladder[at]!)
          expect(Math.min(...steps), `${part}: darkest side up to top`).toBeGreaterThan(lit ? 0 : leastStep)
          for (const side of sides)
            expect(Math.abs(lightness(side) - lightness(ground)), `${part}: side ${side} on ${ground}`).toBeGreaterThan(
              leastStep,
            )
          if (top !== ground)
            expect(Math.abs(lightness(top) - lightness(ground)), `${part}: top ${top} on ${ground}`).toBeGreaterThan(
              leastStep,
            )
        }
      })
})

function drawing(parts: readonly object[], highlight = "", pins: readonly object[] = []) {
  const nodes = new Map<string, doom.TreeNode>()
  const walk = (node: doom.TreeNode) => {
    if (node.name) nodes.set(node.name, node)
    node.children?.forEach(walk)
  }
  walk(block("figure", { parts, groups: [], highlight, pins }, looks[0]!))
  return nodes
}

const plate = { name: "Plate", kind: "box", tone: "lit", at: [0, 0, 0], size: [100, 100, 10] }
const hub = {
  name: "Hub",
  kind: "turned",
  tone: "structure",
  axis: "z",
  at: [50, 50, 10],
  profile: [
    [0, 12],
    [14, 12],
  ],
}

it("grounds a turned hub on a plate and a stud on its cap", () => {
  const nodes = drawing([
    plate,
    hub,
    { name: "Stud", kind: "cylinder", tone: "subject", at: [50, 50, 24], radius: 4, height: 12 },
  ])
  expect(nodes.has("Plate shadow")).toBe(true)
  expect(nodes.has("Hub shadow")).toBe(true)
})

it("casts onto a ghost plate only while highlighted", () => {
  const parts = [
    { ...plate, tone: "ghost" },
    { name: "Stud", kind: "cylinder", tone: "lit", at: [50, 50, 10], radius: 4, height: 12 },
  ]
  expect(drawing(parts).has("Plate shadow")).toBe(false)
  expect(drawing(parts, "Plate").has("Plate shadow")).toBe(true)
  const cover = [plate, { ...hub, tone: "ghost" }]
  expect(drawing(cover).has("Plate shadow")).toBe(false)
  expect(drawing(cover, "Hub").has("Plate shadow")).toBe(true)
})

for (const highlight of ["", "Plate"])
  it(`matches a leader to a lit arrow with highlight "${highlight}"`, () => {
    const arrow = { name: "Rise", kind: "arrow", on: "Plate", move: "+z", tone: highlight ? "subject" : "lit" }
    const nodes = drawing([plate, arrow], highlight, [{ on: "Rise", label: "Rise" }])
    const props = nodes.get("Leader: Rise")?.props
    const leader =
      typeof props === "function"
        ? props({ "Point: Rise": doom.nodeId("point:1"), "End: Rise": doom.nodeId("end:2") })
        : props
    expect(leader?.strokes).toMatchObject([{ color: { var: "accent1" } }])
  })
