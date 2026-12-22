import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const hex = (value: number) => `#${value.toString(16).padStart(6, "0")}`
const [ink, paper, red, blue] = [hex(0x000000), hex(0xffffff), hex(0xff0000), hex(0x0000ff)]
const inkToPaper = `<stop offset="0" stop-color="${ink}"/><stop offset="1" stop-color="${paper}"/>`

async function drawn(svg: string) {
  const { run, node } = await canvas()
  const answer = await run("draw({parent, svg: " + JSON.stringify(svg) + "})")
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const result = answer.fields.result as { layers: string[]; skipped?: { note: string }[] }
  const layers = result.layers.map(node)
  return {
    layers,
    fills: layers.map((layer) => doom.propOf(layer, "fills")),
    strokes: layers.map((layer) => doom.propOf(layer, "strokes")),
    notes: (result.skipped ?? []).map((skipped) => skipped.note),
  }
}

const linear = (angle: number, stops: readonly (readonly [number, string])[]) => ({
  kind: "gradient",
  shape: "linear",
  angle: expect.closeTo(angle, 2),
  stops: stops.map(([at, color]) => ({ at: expect.closeTo(at, 3), color })),
})

it("lays a linear gradient along a wide box at the angle and stops SVG draws", async () => {
  const { fills, notes } = await drawn(
    `<svg viewBox="0 0 300 300">
      <linearGradient id="across">${inkToPaper}</linearGradient>
      <linearGradient id="down" x2="0" y2="100%">${inkToPaper}</linearGradient>
      <linearGradient id="corner" x2="1" y2="1">${inkToPaper}</linearGradient>
      <linearGradient id="turned" gradientTransform="rotate(45 0.5 0.5)">${inkToPaper}</linearGradient>
      <linearGradient id="middle" gradientUnits="userSpaceOnUse" x1="50" x2="150">${inkToPaper}</linearGradient>
      <rect width="200" height="100" fill="url(#across)"/>
      <rect width="200" height="100" fill="url(#down)"/>
      <rect width="200" height="100" fill="url(#corner)"/>
      <rect width="200" height="100" fill="url(#turned)"/>
      <rect width="200" height="100" fill="url(#middle)"/>
    </svg>`,
  )
  const ends = [
    [0, ink],
    [1, paper],
  ] as const
  expect(fills).toEqual([
    [linear(0, ends)],
    [linear(90, ends)],
    [linear((Math.atan2(200, 100) * 180) / Math.PI, ends)],
    [
      linear((Math.atan2(200, 100) * 180) / Math.PI, [
        [0.5 - 0.5 / Math.SQRT2, ink],
        [0.5 + 0.5 / Math.SQRT2, paper],
      ]),
    ],
    [
      linear(0, [
        [0.25, ink],
        [0.75, paper],
      ]),
    ],
  ])
  expect(notes).toEqual([])
})

it("keeps a rotated rect's gradient on its own sides and pads stops that fall outside the box", async () => {
  const { layers, fills } = await drawn(
    `<svg viewBox="0 0 400 400">
      <linearGradient id="g">${inkToPaper}</linearGradient>
      <linearGradient id="wide" gradientUnits="userSpaceOnUse" x1="-100" x2="100">${inkToPaper}</linearGradient>
      <rect x="100" y="150" width="200" height="100" transform="rotate(30 200 200)" fill="url(#g)"/>
      <rect width="200" height="100" fill="url(#wide)"/>
    </svg>`,
  )
  expect(doom.propOf(layers[0]!, "box")?.rotation).toBeCloseTo(30)
  expect(fills).toEqual([
    [
      linear(0, [
        [0, ink],
        [1, paper],
      ]),
    ],
    [
      linear(0, [
        [0, hex(0x808080)],
        [0.5, paper],
      ]),
    ],
  ])
})

it("turns a stroke gradient in the box's own units, as Doom paints strokes", async () => {
  const { fills, strokes } = await drawn(
    `<svg viewBox="0 0 300 300"><linearGradient id="corner" x2="1" y2="1">${inkToPaper}</linearGradient><rect width="200" height="100" fill="url(#corner)" stroke="url(#corner)" stroke-width="8"/></svg>`,
  )
  expect(fills).toEqual([
    [
      linear((Math.atan2(200, 100) * 180) / Math.PI, [
        [0, ink],
        [1, paper],
      ]),
    ],
  ])
  expect(strokes).toEqual([
    [
      linear(45, [
        [0, hex(0x252525)],
        [1, hex(0xdadada)],
      ]),
    ],
  ])
})

it("spreads one user-space gradient across several shapes", async () => {
  const { fills } = await drawn(
    `<svg viewBox="0 0 300 50">
      <linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" x2="300">${inkToPaper}</linearGradient>
      <g fill="url(#g)"><rect width="100" height="50"/><rect x="100" width="100" height="50"/><rect x="200" width="100" height="50"/></g>
    </svg>`,
  )
  const [third, twoThirds] = [hex(0x555555), hex(0xaaaaaa)]
  expect(fills.slice(1)).toEqual([
    [
      linear(0, [
        [0, ink],
        [1, third],
      ]),
    ],
    [
      linear(0, [
        [0, third],
        [1, twoThirds],
      ]),
    ],
    [
      linear(0, [
        [0, twoThirds],
        [1, paper],
      ]),
    ],
  ])
})

it("follows href for stops and attributes and folds a shared stop opacity into the paint", async () => {
  const { fills, notes } = await drawn(
    `<svg viewBox="0 0 100 100" xmlns:xlink="http://www.w3.org/1999/xlink">
      <linearGradient id="base" x2="0" y2="1"><stop offset="0" stop-color="${red}" stop-opacity="0.5"/><stop offset="100%" style="stop-color: ${blue}; stop-opacity: 50%"/></linearGradient>
      <linearGradient id="child" xlink:href="#base"/>
      <linearGradient id="grandchild" href="#child" x2="1" y2="0"/>
      <rect width="100" height="100" fill="url(#child)"/>
      <rect width="100" height="100" fill="url(#grandchild)" fill-opacity="0.5"/>
    </svg>`,
  )
  const stops = [
    [0, red],
    [1, blue],
  ] as const
  expect(fills).toEqual([[{ ...linear(90, stops), opacity: 0.5 }], [{ ...linear(0, stops), opacity: 0.25 }]])
  expect(notes).toEqual([])
})

it("draws at the most opaque stop when stop opacities differ, and says so once", async () => {
  const { fills, notes } = await drawn(
    `<svg viewBox="0 0 100 100"><linearGradient id="vanish"><stop offset="0" stop-color="${red}" stop-opacity="0.8"/><stop offset="1" stop-opacity="0"/></linearGradient><rect width="100" height="100" fill="url(#vanish)"/></svg>`,
  )
  expect(fills).toEqual([[{ kind: "solid", color: red, opacity: 0.8 }]])
  expect(notes).toEqual([
    '"#vanish" fades its stops\' opacity, which a Doom gradient cannot, so it draws at 0.8 opacity.',
  ])
})

it("fades stops into the solid shape behind them, so a glow keeps its falloff", async () => {
  const { fills, notes } = await drawn(
    `<svg viewBox="0 0 200 200"><radialGradient id="glow"><stop offset="0" stop-color="${red}"/><stop offset="1" stop-color="${red}" stop-opacity="0"/></radialGradient><rect width="200" height="200" fill="${blue}"/><circle cx="100" cy="100" r="60" fill="url(#glow)"/></svg>`,
  )
  expect(fills[1]).toEqual([
    {
      kind: "gradient",
      shape: "radial",
      angle: 0,
      stops: [
        { at: 0, color: red },
        { at: 1, color: blue },
      ],
    },
  ])
  expect(notes).toEqual([])
})

it("maps a centered radial gradient to the box and scales its stops by the radius", async () => {
  const { fills, notes } = await drawn(
    `<svg viewBox="0 0 300 100">
      <radialGradient id="glow">${inkToPaper}</radialGradient>
      <radialGradient id="tight" r="25%">${inkToPaper}</radialGradient>
      <radialGradient id="aside" cx="30%">${inkToPaper}</radialGradient>
      <ellipse cx="50" cy="50" rx="50" ry="40" fill="url(#glow)"/>
      <rect x="100" width="100" height="100" fill="url(#tight)"/>
      <circle cx="250" cy="50" r="50" fill="url(#aside)"/>
    </svg>`,
  )
  const radial = (stops: readonly (readonly [number, string])[]) => ({
    kind: "gradient",
    shape: "radial",
    angle: 0,
    stops: stops.map(([at, color]) => ({ at, color })),
  })
  expect(fills).toEqual([
    [
      radial([
        [0, ink],
        [1, paper],
      ]),
    ],
    [
      radial([
        [0, ink],
        [0.5, paper],
      ]),
    ],
    [
      radial([
        [0, ink],
        [1, paper],
      ]),
    ],
  ])
  expect(notes).toEqual(['"#aside" is centered off the middle of the box, so it draws centered.'])
})

it("reads named, hsl, rgb, alpha hex, current and template colors", async () => {
  const { fills, strokes, notes } = await drawn(
    `<svg viewBox="0 0 100 100" color="tomato">
      <rect width="10" height="10" fill="cornflowerblue"/>
      <rect width="10" height="10" fill="hsl(210, 50%, 40%)"/>
      <rect width="10" height="10" fill="hsl(0.5turn 100% 50% / 0.5)"/>
      <rect width="10" height="10" fill="rgb(100% 50% 0% / 25%)"/>
      <rect width="10" height="10" fill="${hex(0x336699)}80"/>
      <rect width="10" height="10" fill="currentColor"/>
      <rect width="10" height="10" fill="accent1+40" stroke="var(--text2)"/>
      <rect width="10" height="10" fill="transparent" stroke="text-20"/>
    </svg>`,
  )
  expect(fills).toEqual([
    [{ kind: "solid", color: hex(0x6495ed) }],
    [{ kind: "solid", color: hex(0x336699) }],
    [{ kind: "solid", color: hex(0x00ffff), opacity: 0.5 }],
    [{ kind: "solid", color: hex(0xff8000), opacity: 0.25 }],
    [{ kind: "solid", color: hex(0x336699), opacity: 128 / 255 }],
    [{ kind: "solid", color: hex(0xff6347) }],
    [{ kind: "solid", color: { var: "accent1", tint: 0.4 } }],
    [],
  ])
  expect(strokes.slice(6)).toEqual([
    [{ kind: "solid", color: { var: "text2" } }],
    [{ kind: "solid", color: { var: "text", tint: -0.2 } }],
  ])
  expect(notes).toEqual([])
})

it("paints currentColor with no color set in the template's text color", async () => {
  const { strokes } = await drawn(
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 4 L20 20"/></svg>`,
  )
  expect(strokes).toEqual([[{ kind: "solid", color: { var: "text" } }]])
})

it("falls back from patterns and draws a gradient stroke on a level line as one color", async () => {
  const { fills, strokes, notes } = await drawn(
    `<svg viewBox="0 0 200 100">
      <pattern id="dots" width="4" height="4"><circle cx="2" cy="2" r="1"/></pattern>
      <linearGradient id="g" gradientUnits="userSpaceOnUse" x2="200">${inkToPaper}</linearGradient>
      <rect width="100" height="50" fill="url(#dots) ${red}"/>
      <path d="M0 80 H200" stroke="url(#g)" stroke-width="4"/>
    </svg>`,
  )
  expect(fills[0]).toEqual([{ kind: "solid", color: red }])
  expect(strokes[1]).toEqual([{ kind: "solid", color: hex(0x808080) }])
  expect(notes).toEqual([
    `"url(#dots) ${red}" is not a gradient this import reads, so it paints "${red}".`,
    'A Doom gradient stroke cannot paint a straight horizontal or vertical line, so "#g" draws as one color.',
  ])
})

it("keeps short dash arrays as Doom's dash or dot and cuts long dashes into the path", async () => {
  const { layers, notes } = await drawn(
    `<svg viewBox="0 0 100 100" fill="none" stroke="${ink}" stroke-width="2">
      <path d="M0 10 H100" stroke-dasharray="6 4"/>
      <path d="M0 20 H100" stroke-dasharray="0 6" stroke-linecap="round"/>
      <path d="M0 30 H100" stroke-dasharray="40 4"/>
    </svg>`,
  )
  expect(layers.map((layer) => doom.propOf(layer, "stroke")?.dash)).toEqual(["dash", "dot", "solid"])
  expect(doom.propOf(layers[2]!, "geometry")).toMatchObject({ d: expect.stringMatching(/M.*M.*M/) })
  expect(notes).toEqual([])
})
