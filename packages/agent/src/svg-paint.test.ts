import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it, vi } from "vitest"
import { canvas } from "./testing/draw-canvas.js"
import { black, grey, twoFifths, white } from "./testing/svg-colors-art.js"

vi.mock("@airdesign/catalog", async (original) => ({ ...(await original<object>()), stampedFormat: 9 }))

async function painted(defs: string, shape: string) {
  const { run, view } = await canvas()
  const answer = await run(`draw({parent, svg: ${JSON.stringify(`<defs>${defs}</defs>${shape}`)}})`)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { id, left } = answer.fields.result as {
    id: doom.NodeId
    left?: string[]
  }
  const [layer] = doom.childrenOf(view(), id)
  return { layer: layer!, fill: doom.propOf(layer, "fills")?.[0], left }
}
const stops = `<stop offset="0" stop-color="black"/><stop offset="1" stop-color="white"/>`
const box = `<rect width="200" height="100" fill="url(#g)"/>`

it("keeps the part of a drawing-wide gradient each shape covers", async () => {
  const wide = `<linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="500" y2="0">${stops}</linearGradient>`
  const { fill, left } = await painted(wide, box)
  expect(fill).toMatchObject({
    shape: "linear",
    angle: 0,
    stops: [
      { at: 0, color: black },
      { at: 1, color: twoFifths },
    ],
  })
  expect(left).toBeUndefined()
})

it("turns a gradient through its transform and its href, over the box it paints", async () => {
  const { fill } = await painted(
    `<linearGradient id="a">${stops}</linearGradient><linearGradient id="g" href="#a" gradientTransform="rotate(90)"/>`,
    box,
  )
  expect(fill).toMatchObject({
    angle: 90,
    stops: [
      { at: 0, color: black },
      { at: 1, color: white },
    ],
  })
})

it("keeps an off-centre radial gradient where it was drawn, on the shape's own box", async () => {
  const { layer, fill, left } = await painted(
    `<radialGradient id="g" cx=".25" cy=".25" r=".75">${stops}</radialGradient>`,
    `<ellipse cx="100" cy="50" rx="100" ry="50" fill="url(#g)"/>`,
  )
  expect(doom.propOf(layer, "box")).toMatchObject({ w: 200, h: 100 })
  expect(fill).toEqual({
    kind: "gradient",
    shape: "radial",
    angle: 0,
    center: { x: 0.25, y: 0.25 },
    radius: { x: 0.75, y: 0.75 },
    stops: [
      { at: 0, color: black },
      { at: 1, color: white },
    ],
  })
  expect(left).toBeUndefined()
})

it("places a drawing-wide light on each shape it falls on, and repeats it as far as the shape reaches", async () => {
  const wide = (spread: string) =>
    `<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="50" cy="50" r="50" spreadMethod="${spread}">${stops}</radialGradient>`
  const pad = await painted(wide("pad"), box)
  expect(pad.fill).toMatchObject({ center: { x: 0.25, y: 0.5 }, radius: { x: 0.25, y: 0.5 } })
  const repeat = await painted(wide("repeat"), box)
  const { radius } = repeat.fill as { radius: { x: number; y: number } }
  expect(radius.x * 200).toBeCloseTo(Math.hypot(150, 50), 1)
  expect(radius.y * 100).toBeCloseTo(Math.hypot(150, 50), 1)
  expect([pad.left, repeat.left]).toEqual([undefined, undefined])
})

it("fades each stop by its own opacity, and shares one opacity over the whole paint", async () => {
  const fade = (from: string, to: string) => `<linearGradient id="g">
    <stop stop-color="navy" stop-opacity="${from}"/><stop offset="1" stop-color="navy" stop-opacity="${to}"/></linearGradient>`
  const { fill, left } = await painted(fade("0", "1"), box)
  expect(fill).toMatchObject({ kind: "gradient", stops: [{ at: 0, opacity: 0 }, { at: 1 }] })
  expect((fill as { stops: readonly object[] }).stops).toHaveLength(2)
  expect(left).toBeUndefined()
  expect((await painted(fade(".5", ".5"), box)).fill).toMatchObject({ kind: "solid", opacity: 0.5 })
})

it("mixes the colour of a fade between two colours as SVG does", async () => {
  const { fill } = await painted(
    `<linearGradient id="g"><stop stop-color="black"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>`,
    box,
  )
  const { stops: made } = fill as { stops: readonly { at: number; opacity?: number }[] }
  expect(made.length).toBeGreaterThan(6)
  const middle = made.find(({ at }) => at === 0.5)!
  expect(middle).toMatchObject({ opacity: 0.5, color: grey })
})

it.each([
  [`<radialGradient id="g" fx=".2">${stops}</radialGradient>`, box],
  [`<radialGradient id="g" gradientTransform="rotate(30) scale(1 .5)">${stops}</radialGradient>`, box],
])("names what a gradient loses: %s", async (defs, shape) => {
  const { fill, left } = await painted(defs, shape)
  expect(left).toEqual([expect.stringMatching(/"g".*rings/)])
  expect(fill).toMatchObject({ kind: "gradient", shape: "radial" })
})

const farLight = `<radialGradient id="g" gradientUnits="userSpaceOnUse" cx="1000" cy="0" r="1250">${stops}</radialGradient>`

it("shades a small shape far from a light by how far it sits, not by the nearest light a fill can hold", async () => {
  const { fill, left } = await painted(farLight, `<rect width="20" height="20" y="-10" fill="url(#g)"/>`)
  expect(fill).toMatchObject({ kind: "gradient", shape: "linear", angle: 180 })
  const [near, far] = (fill as Extract<doom.Paint, { kind: "gradient" }>).stops.map(
    ({ color }) => doom.channels(doom.resolveColor(color, testTheme))[0],
  )
  expect(near).toBeCloseTo((980 / 1250) * 255, -0.5)
  expect(far).toBeCloseTo((1000 / 1250) * 255, -0.5)
  expect(left).toBeUndefined()
})

it("keeps a round light on a long thin shape that bends too much for a straight one", async () => {
  const { layer } = await painted(farLight, `<rect width="2000" height="4" y="100" fill="url(#g)"/>`)
  expect(layer.type).toBe("frame")
})
