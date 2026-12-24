import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"
import { canvas } from "./testing/draw-canvas.js"
import { black, white } from "./testing/svg-colors-art.js"

vi.mock("@airdesign/catalog", async (original) => ({ ...(await original<object>()), stampedFormat: 8 }))

const newer = new Set(["opacity", "center", "radius"])

function written(value: unknown): readonly string[] {
  if (typeof value !== "object" || value === null) return []
  if (Array.isArray(value)) return value.flatMap(written)
  const held = value as Readonly<Record<string, unknown>>
  const stops = Array.isArray(held.stops) ? (held.stops as object[]) : []
  return [
    ...(stops.length === 0 ? [] : Object.keys(held).filter((key) => key !== "opacity" && newer.has(key))),
    ...stops.flatMap((stop) => Object.keys(stop).filter((key) => newer.has(key))),
    ...Object.values(held).flatMap(written),
  ]
}

const stored = (view: doom.Doom) => [...view.nodes.values()].flatMap((node) => written(node))

const fade = `<stop stop-color="red"/><stop offset=".6" stop-color="blue" stop-opacity=".3"/><stop offset="1" stop-color="blue" stop-opacity="0"/>`
const opaque = `<stop stop-color="red"/><stop offset="1" stop-color="blue"/>`
const kinds = [fade, opaque].flatMap((stops, i) => [
  `<linearGradient id="g${i}0">${stops}</linearGradient>`,
  `<linearGradient id="g${i}1" x1=".2" y2="1" spreadMethod="reflect">${stops}</linearGradient>`,
  `<radialGradient id="g${i}2">${stops}</radialGradient>`,
  `<radialGradient id="g${i}3" cx=".2" cy=".8" r=".9">${stops}</radialGradient>`,
  `<radialGradient id="g${i}4" fx=".2" gradientTransform="rotate(30) scale(1 .5)" spreadMethod="repeat">${stops}</radialGradient>`,
])
const defs = `<defs>${kinds.join("")}<filter id="soft"><feGaussianBlur stdDeviation="4"/></filter>
  <filter id="drop"><feDropShadow dx="2" dy="2" stdDeviation="3"/></filter>
  <clipPath id="cut"><circle cx="60" cy="60" r="50"/></clipPath></defs>`
const names = [0, 1].flatMap((i) => [0, 1, 2, 3, 4].map((k) => `url(#g${i}${k})`))
const shapes = (paint: string) => [
  `<rect id="Box" width="120" height="80" fill="${paint}"/>`,
  `<path d="M0 0H90V90H0ZM20 20H60V60H20Z" fill-rule="evenodd" fill="${paint}" stroke="${paint}" stroke-width="12" stroke-linecap="butt"/>`,
  `<path d="M0 50H200" fill="none" stroke="${paint}" stroke-width="9" stroke-dasharray="30 30"/>`,
  `<g clip-path="url(#cut)"><rect width="120" height="80" fill="${paint}" stroke="${paint}" stroke-width="6"/></g>`,
  `<g filter="url(#soft)"><rect width="120" height="80" fill="${paint}"/></g>`,
  `<g filter="url(#drop)"><rect width="120" height="80" fill="${paint}"/></g>`,
]

it.each(names)("draws %s without a field that open tabs cannot read yet", async (paint) => {
  const { run, view } = await canvas()
  const answer = await run(`draw({parent, svg: ${JSON.stringify(defs + shapes(paint).join(""))}})`)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(stored(view())).toEqual([])
})

it("redraws, copies and saves a faded part without those fields", async () => {
  const { run, view } = await canvas()
  const svg = (paint: string) => JSON.stringify(defs + shapes(paint)[0]!)
  const answer = await run(`const art = draw({parent, svg: ${svg("url(#g02)")}})
    draw({...art.space, target: art.parts.Box, svg: ${svg("url(#g03)")}})
    copy({targets: [art.id]})
    define({name: "deck/glow", target: art.id})`)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(stored(view())).toEqual([])
})

const plain = `{gradient: ["accent1", "text"]}`
const raw = (more: object, stop: object) =>
  JSON.stringify({
    kind: "gradient",
    shape: "radial",
    angle: 0,
    stops: [
      { at: 0, color: black, ...stop },
      { at: 1, color: white },
    ],
    ...more,
  })
const asked = [
  raw({}, { opacity: 0 }),
  raw({ center: { x: 0.2, y: 0.2 } }, {}),
  raw({ radius: { x: 0.2, y: 0.2 } }, {}),
  `{...${plain}, center: {x: .2, y: .2}}`,
  `{...${plain}, radius: {x: .2, y: .2}}`,
  `{...${plain}, opacities: [1, 0]}`,
  `{gradient: [{color: "accent1", opacity: 0}, "text"]}`,
]
const ways = (fill: string) => [
  `insert({parent, kind: "shape", box, fill: ${fill}})`,
  `update({target: card, fill: ${fill}})`,
  `update({target: parent, fill: ${fill}})`,
  `draw({parent, paths: [{d: "M0 0H9V9Z", fill: ${fill}}]})`,
]

it("takes those fields from no other operation an agent can call", async () => {
  const { run, view } = await canvas()
  const box = "const box = {x: 0, y: 0, w: 90, h: 90}\n"
  const made = await run(`${box}insert({parent, kind: "shape", box, fill: ${plain}, name: "Card"})`)
  expect(made.ok, JSON.stringify(made.fields)).toBe(true)
  const card = `${box}const card = ${JSON.stringify([...view().nodes.values()].at(-1)!.id)}\n`
  for (const way of ways(plain)) {
    const answer = await run(card + way)
    expect(answer.ok, `${way} ${String(answer.fields.note)}`).toBe(true)
  }
  for (const way of asked.flatMap(ways)) {
    await run(card + way)
    expect(stored(view()), way).toEqual([])
  }
})
