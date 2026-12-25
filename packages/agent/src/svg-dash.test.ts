import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { canvas } from "./testing/draw-canvas.js"

async function drawn(inside: string) {
  const { run, view } = await canvas()
  const svg = `<svg viewBox="0 0 1920 1080">${inside}</svg>`
  const answer = await run(`draw({parent, svg: ${JSON.stringify(svg)}})`)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const { id, parts, left } = answer.fields.result as {
    id: doom.NodeId
    parts: Record<string, doom.NodeId>
    left?: readonly string[]
  }
  const corner = doom.propOf(view().nodes.get(id), "box")!
  const layer = (key: string) => view().nodes.get(parts[key]!)!
  const box = (key: string) => {
    const { x, y, w, h } = doom.propOf(layer(key), "box")!
    return { x: x + corner.x, y: y + corner.y, w, h }
  }
  return { left, layer, box, kids: (key: string) => doom.childrenOf(view(), parts[key]!) }
}

const at = (x: number, y: number, w: number, h: number) => ({
  x: expect.closeTo(x, 0),
  y: expect.closeTo(y, 0),
  w: expect.closeTo(w, 0),
  h: expect.closeTo(h, 0),
})
const ring = (dash: string, more = `stroke-width="2"`) =>
  `<circle id="Ring" cx="500" cy="500" r="100" fill="none" stroke="teal" ${more} stroke-dasharray="${dash}"/>`
const around = 2 * Math.PI * 100

it.each([
  ["a quarter from three o'clock", ring(`${String(around / 4)} ${String(around)}`), at(500, 500, 100, 100)],
  ["a pathLength", ring("25 100", `stroke-width="2" pathLength="100"`), at(500, 500, 100, 100)],
  [
    "an offset past the start",
    ring("50 50", `stroke-width="2" pathLength="100" stroke-dashoffset="25"`),
    at(500, 400, 100, 200),
  ],
  [
    "a turn to twelve o'clock",
    ring("25 75", `pathLength="100" transform="rotate(-90 500 500)"`),
    at(500, 400, 100, 100),
  ],
])("draws a dash that leaves one arc as that arc: %s", async (_, svg, box) => {
  const { layer, box: boxOf, left } = await drawn(svg)
  expect(boxOf("Ring")).toEqual(box)
  expect(layer("Ring")).toMatchObject({ geometry: { kind: "path" }, stroke: { dash: "solid" } })
  expect(left).toBeUndefined()
})

it("keeps the ends of a wide ring flat unless they are asked to be round, and its fill whole", async () => {
  const flat = await drawn(ring("50 100", `stroke-width="40" pathLength="100"`))
  const wide = flat.box("Ring")
  expect([wide.w, wide.h].map((side) => Math.round(side / 10) * 10)).toEqual([240, 120])
  expect(flat.layer("Ring")).toMatchObject({ fills: [{ kind: "solid" }] })
  const round = await drawn(ring("50 100", `stroke-width="40" stroke-linecap="round" pathLength="100"`))
  expect(round.box("Ring")).toEqual(at(400, 500, 200, 100))
  expect(round.layer("Ring")).toMatchObject({ stroke: { weight: 40, dash: "solid" } })
  const filled = await drawn(ring("50 100", `stroke-width="2" pathLength="100"`).replace("none", "gold"))
  expect(filled.kids("Ring").map((node) => [doom.propOf(node, "name"), doom.propOf(node, "box")!.h])).toEqual([
    ["Fill", 200],
    ["Stroke", expect.closeTo(100, 0)],
  ])
})

it.each([10, 25, 73])("draws a straight progress bar at %i% to its written length", async (percent) => {
  const line = `x1="100" y1="200" x2="900" y2="200" stroke="teal" stroke-width="4" pathLength="100"`
  const { box } = await drawn(
    `<line id="Bar" ${line} stroke-dasharray="${String(percent)} 100"/>
    <line id="Later" ${line} transform="translate(0 100)" stroke-dasharray="${String(percent)} 100" stroke-dashoffset="-20"/>`,
  )
  expect(box("Bar")).toEqual(at(100, 198, percent * 8, 4))
  expect(box("Later")).toEqual(at(260, 298, Math.min(percent, 80) * 8, 4))
})

it("cuts a pie of four dashed slices along its radii, with no gap or overlap", async () => {
  const slices = [0, 1, 2, 3].map(
    (i) =>
      `<circle id="S${String(i)}" cx="500" cy="500" r="40" fill="none" stroke="teal" stroke-width="80" pathLength="100" stroke-linecap="butt" stroke-dasharray="25 75" stroke-dashoffset="${String(-25 * i)}"/>`,
  )
  const { box } = await drawn(slices.join(""))
  const corners = [
    [500, 500],
    [420, 500],
    [420, 420],
    [500, 420],
  ] as const
  corners.forEach(([x, y], i) => {
    const slice = box(`S${String(i)}`)
    for (const [side, value] of Object.entries({ x, y, w: 80, h: 80 }))
      expect(slice[side as "x"], `S${String(i)} ${side}`).toBeCloseTo(value, 1)
  })
})

it("draws a full ring whole, and none of an empty one", async () => {
  const full = await drawn(ring("100 100", `stroke-width="8" pathLength="100"`))
  expect(full.layer("Ring")).toMatchObject({ geometry: { kind: "ellipse" }, stroke: { dash: "solid" } })
  const written = await drawn(ring("628.3 628.3"))
  expect(written.layer("Ring")).toMatchObject({ geometry: { kind: "ellipse" }, stroke: { dash: "solid" } })
  const empty = await drawn(`<rect id="Box" width="9" height="9"/>${ring("0 100")}`)
  expect(() => empty.layer("Ring").id).toThrow()
})

it.each([
  ["round", `<path id="Dash" d="M0 0H200" stroke="teal" stroke-width="4" stroke-dasharray="20 6"/>`, "dash"],
  ["flat", ring("20 6").replace("Ring", "Dash"), "dash"],
  ["flat", `<rect id="Dash" width="90" height="90" fill="none" stroke="teal" stroke-dasharray="9 6"/>`, "dash"],
  ["round", ring("2 6").replace("Ring", "Dash"), "dot"],
])("says a repeated dash takes the deck's own pattern with %s marks", async (marks, svg, dash) => {
  const { layer, left } = await drawn(svg)
  expect(layer("Dash")).toMatchObject({ stroke: { dash } })
  expect(left).toEqual([expect.stringContaining(`AirDesign's own dash or dot pattern, with ${marks} marks`)])
})
