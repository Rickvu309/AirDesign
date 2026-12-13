import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "../../tree/index.js"
import { arrowProblems, arrowShape, hostOf } from "./arrows.js"
import { type Flat, project, viewOf } from "./camera.js"
import { figureProblems } from "./checks.js"
import { figureCaps } from "./facts.js"
import { liveFigure, paintFigure, sketchFigure } from "./paint.js"
import { readScene } from "./scene.js"

type Raw = Readonly<Record<string, unknown>>

const box = (name: string, at: readonly number[], size: readonly number[], more: Raw = {}): Raw => ({
  name,
  kind: "box",
  tone: "structure",
  at,
  size,
  ...more,
})
const stand: readonly Raw[] = [
  box("Base", [-60, -40, 0], [120, 80, 8], { tone: "base" }),
  box("Post", [-50, -6, 8], [12, 12, 80]),
  box("Slider", [-38, -10, 30], [24, 20, 20], { tone: "lit", group: "slide" }),
  { name: "Shaft", kind: "rod", tone: "subject", axis: "x", at: [10, 0, 40], length: 40, radius: 6 },
  box("Bearing", [20, -8, 8], [12, 16, 26]),
  {
    name: "Feed",
    kind: "pipe",
    tone: "subject",
    radius: 4,
    points: [
      [40, 20, 8],
      [40, 20, 60],
      [0, 20, 60],
    ],
  },
  box("Lid", [34, -30, 8], [24, 24, 30]),
  box("Bolt", [40, -24, 38], [4, 4, 4]),
  box("Tank floor", [-58, 22, 8], [20, 14, 2]),
]
const scene = (arrows: readonly Raw[], more: Raw = {}) => ({
  groups: [{ name: "slide", apart: [0, 0, 40] }],
  parts: [...stand, ...arrows],
  ...more,
})
const room = {
  w: 900,
  h: 500,
  pad: 6,
  shade: [
    "{opacity.figure.shade.0}",
    "{opacity.figure.shade.1}",
    "{opacity.figure.shade.2}",
    "{opacity.figure.shade.3}",
  ] as const,
  finish: { base: 0.92, structure: 0.78, subject: 0.65 },
  shadowReach: 0.3,
  litBody: 0.48,
  litShade: [-0.42, -0.19, 0.01, 0.22],
  marks: { tail: 0.2, dot: 0.18 },
}
const labels = { w: 160, gap: 16, space: 8, line: 18, inset: 4 }

function refusal(raw: unknown) {
  try {
    readScene(raw)
    return undefined
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
}

const cameras = [-150, -100, -40, 0, 40, 100, 150].flatMap((azimuth) =>
  [15, 40, 70].map((elevation) => ({ azimuth, elevation })),
)

describe("figure arrows", () => {
  it("reads an arrow on a part and refuses one that names no part, two motions, or a way it does not know", () => {
    const read = readScene(scene([{ name: "Up", kind: "arrow", on: "Slider", move: "+z" }]))
    expect(read.arrows).toEqual([
      {
        name: "Up",
        kind: "arrow",
        tone: "subject",
        on: "Slider",
        group: "slide",
        motion: "move",
        way: { axis: 2, sign: 1 },
      },
    ])
    expect(read.parts.some(({ name }) => name === "Up")).toBe(false)
    expect(refusal(scene([{ name: "Up", kind: "arrow", on: "Gone", move: "+z" }]))).toContain(
      `"Up" sits on "Gone", but no part has that name`,
    )
    expect(refusal(scene([{ name: "Up", kind: "arrow", on: "Slider", move: "+z", turn: "z" }]))).toContain(
      "exactly one of move, turn or through",
    )
    expect(refusal(scene([{ name: "Up", kind: "arrow", on: "Slider", move: "up" }]))).toContain(`"Up" move is "+x"`)
    expect(refusal(scene([{ name: "In", kind: "arrow", on: "Feed", move: "+x" }]))).toContain(`"forward" or "back"`)
    expect(refusal(scene([{ name: "Post", kind: "arrow", on: "Slider", move: "z" }]))).toContain(
      `two parts are named "Post"`,
    )
    expect(refusal(scene([{ name: "Up", kind: "arrow", on: "Slider", move: "z", group: "other" }]))).toContain(
      `moves with "Slider"`,
    )
  })

  it("is refused, not left behind, when its part is removed", () => {
    const raw = scene([{ name: "Up", kind: "arrow", on: "Lid", move: "+z" }])
    const without = { ...raw, parts: raw.parts.filter(({ name }) => name !== "Lid" && name !== "Bolt") }
    expect(refusal(without)).toContain(`"Up" sits on "Lid", but no part has that name`)
  })

  it("points the way its part moves from every camera", () => {
    for (const camera of cameras) {
      const view = viewOf(camera)
      for (const [way, axis, sign] of [
        ["+x", 0, 1],
        ["-x", 0, -1],
        ["+y", 1, 1],
        ["-y", 1, -1],
        ["+z", 2, 1],
        ["-z", 2, -1],
      ] as const) {
        const raw = scene([{ name: "Push", kind: "arrow", on: "Lid", move: way }], { camera })
        const [arrow] = readScene(raw).arrows
        const host = hostOf([
          [
            [34, 58],
            [-30, -6],
            [8, 38],
          ],
        ])
        const { tips, outline } = arrowShape(arrow!, host, 120, view)
        const unit = [0, 0, 0].map((_, at) => (at === axis ? sign : 0)) as unknown as [number, number, number]
        const [a, b] = [project([0, 0, 0], view), project(unit, view)]
        const screen: Flat = [b[0] - a[0], b[1] - a[1]]
        if (Math.hypot(...screen) < 0.3) continue
        const middle = outline.reduce(
          (sum, [x, y]) => [sum[0] + x / outline.length, sum[1] + y / outline.length],
          [0, 0],
        )
        const ahead = (tips[0]![0] - middle[0]) * screen[0] + (tips[0]![1] - middle[1]) * screen[1]
        expect(ahead, `${way} at ${JSON.stringify(camera)}`).toBeGreaterThan(0)
      }
    }
  })

  it("turns the way the right hand curls round its axis", () => {
    const view = viewOf({ azimuth: 40, elevation: 30 })
    const raw = scene([{ name: "Spin", kind: "arrow", on: "Shaft", turn: "+x" }])
    const host = hostOf([
      [
        [10, 50],
        [-6, 6],
        [34, 46],
      ],
    ])
    const plus = arrowShape(readScene(raw).arrows[0]!, host, 120, view)
    const minus = arrowShape(
      readScene(scene([{ name: "Spin", kind: "arrow", on: "Shaft", turn: "-x" }])).arrows[0]!,
      host,
      120,
      view,
    )
    expect(plus.tips).toHaveLength(1)
    expect(Math.hypot(plus.tips[0]![0] - minus.tips[0]![0], plus.tips[0]![1] - minus.tips[0]![1])).toBeGreaterThan(1)
    const both = arrowShape(
      readScene(scene([{ name: "Spin", kind: "arrow", on: "Shaft", turn: "x" }])).arrows[0]!,
      host,
      120,
      view,
    )
    expect(both.tips).toHaveLength(2)
  })

  it("moves with its part when the figure comes apart", () => {
    const raw = scene([{ name: "Up", kind: "arrow", on: "Slider", move: "+z" }])
    const shapeAt = (apart: number) => {
      const sketch = sketchFigure(readScene({ ...raw, pose: { apart } }), room)
      return sketch.pieces.find(({ name }) => name === "Up")!.paths[0]!
    }
    const [together, apart] = [shapeAt(0), shapeAt(1)]
    expect(apart.start[1]).toBeLessThan(together.start[1])
  })

  it("draws after every solid, in blue when lit and in ink otherwise, quiet beside a highlight", () => {
    const raw = scene([
      { name: "Up", kind: "arrow", tone: "lit", on: "Slider", move: "+z" },
      { name: "In", kind: "arrow", on: "Feed", move: "forward" },
    ])
    const pieces = sketchFigure(readScene(raw), room).pieces
    const [up, flow] = ["Up", "In"].map((name) => pieces.findIndex((piece) => piece.name === name))
    expect(Math.min(up!, flow!)).toBeGreaterThan(pieces.length - 3)
    const color = (sketch: typeof pieces, name: string) =>
      (sketch.find((piece) => piece.name === name)!.look.fills[0] as { color: { var: string } }).color.var
    expect(color(pieces, "Up")).toBe("accent1")
    expect(color(pieces, "In")).toBe("text2")
    const lit = sketchFigure(readScene({ ...raw, highlight: "Feed" }), room).pieces
    expect(color(lit, "In")).toBe("accent1")
    expect(lit.find((piece) => piece.name === "Up")!.look.fills[0]).toMatchObject({ opacity: "{opacity.400}" })
  })

  it("never runs under a label: labels sit outside every arrow, at every camera", () => {
    const raw = scene(
      [
        { name: "Up", kind: "arrow", on: "Slider", move: "z" },
        { name: "Spin", kind: "arrow", on: "Shaft", turn: "+x" },
        { name: "In", kind: "arrow", on: "Feed", move: "forward" },
      ],
      {
        pins: [
          { on: "Slider", label: "Slider" },
          { on: "Spin", label: "Turns the shaft" },
          { on: "In", label: "Water in" },
          { on: "Post", label: "Post" },
        ],
      },
    )
    for (const camera of cameras) {
      const read = readScene({ ...raw, camera })
      const sketch = sketchFigure(read, { ...room, labels: { ...labels, heights: read.pins.map(() => 36) } })
      const outlines = sketch.pieces
        .filter(({ name }) => ["Up", "Spin", "In"].includes(name))
        .flatMap(({ paths }) => paths.flatMap(({ start, commands }) => [start, ...commands.map(({ to }) => to)]))
      for (const { label } of sketch.callouts)
        for (const [x, y] of outlines)
          expect(
            x > label.x && x < label.x + label.w && y > label.y && y < label.y + label.h,
            JSON.stringify(camera),
          ).toBe(false)
      expect(sketch.callouts.map(({ on }) => on).toSorted()).toEqual(["In", "Post", "Slider", "Spin"])
    }
  })

  it("draws in the live sketch a person turns by hand", () => {
    const raw = scene([{ name: "Up", kind: "arrow", on: "Slider", move: "+z" }])
    const live = liveFigure(
      readScene(raw),
      room,
      () => 1,
      (color) => color.var,
    )
    const painted = paintFigure(readScene(raw), room)
    expect(live.pieces.length).toBe(sketchFigure(readScene(raw), room).pieces.length)
    expect(painted.layers.some(({ name }) => name === "Up")).toBe(true)
  })

  it("finds an arc seen edge-on and an arrow pointed at the reader, and stays quiet otherwise", () => {
    const at = (camera: Raw, arrow: Raw) =>
      arrowProblems(readScene(scene([arrow], { camera })).arrows, readScene(scene([arrow], { camera })).camera).map(
        ({ code }) => code,
      )
    expect(at({ azimuth: 90, elevation: 15 }, { name: "Spin", kind: "arrow", on: "Shaft", turn: "+x" })).toEqual([
      "figure-arrow-unseen",
    ])
    expect(at({ azimuth: 40, elevation: 30 }, { name: "Spin", kind: "arrow", on: "Shaft", turn: "+x" })).toEqual([])
    expect(at({ azimuth: 40, elevation: 80 }, { name: "Up", kind: "arrow", on: "Slider", move: "+z" })).toEqual([
      "figure-arrow-unseen",
    ])
    expect(at({ azimuth: 40, elevation: 30 }, { name: "Up", kind: "arrow", on: "Slider", move: "+z" })).toEqual([])
    const found = figureProblems(
      readScene(
        scene([{ name: "Up", kind: "arrow", on: "Slider", move: "+z" }], { camera: { azimuth: 40, elevation: 80 } }),
      ),
      { tail: 0.2, dot: 0.18 },
    )
    expect(found.map(({ code }) => code)).toContain("figure-arrow-unseen")
  })

  it("names the nearest camera that shows the arrow and the block call that sets it, and that camera clears it", () => {
    for (const [camera, arrow] of [
      [
        { azimuth: 90, elevation: 15 },
        { name: "Spin", kind: "arrow", on: "Shaft", turn: "+x" },
      ],
      [
        { azimuth: 40, elevation: 80 },
        { name: "Up", kind: "arrow", on: "Slider", move: "+z" },
      ],
      [
        { azimuth: 0, elevation: 10 },
        { name: "Push", kind: "arrow", on: "Lid", move: "+x" },
      ],
    ] as const) {
      const read = readScene(scene([arrow], { camera }))
      const [said] = arrowProblems(read.arrows, read.camera)
      expect(said!.says).toContain("update({ target: figure, props: { camera } })")
      const [, azimuth, elevation] = /azimuth: (-?\d+), elevation: (\d+)/.exec(said!.says)!.map(Number)
      expect(Math.abs(azimuth! - camera.azimuth) + Math.abs(elevation! - camera.elevation)).toBeLessThan(60)
      const fixed = readScene(scene([arrow], { camera: { azimuth, elevation } }))
      expect(arrowProblems(fixed.arrows, fixed.camera)).toEqual([])
    }
  })

  it("names one camera that shows every arrow, so fixing one arrow never hides another", () => {
    const arrows = [
      { name: "Up", kind: "arrow", on: "Slider", move: "+z" },
      { name: "Spin", kind: "arrow", on: "Shaft", turn: "+y" },
    ]
    const read = readScene(scene(arrows, { camera: { azimuth: 0, elevation: 80 } }))
    const said = arrowProblems(read.arrows, read.camera)
    expect(said.length).toBeGreaterThan(0)
    for (const { says } of said) {
      const [, azimuth, elevation] = /azimuth: (-?\d+), elevation: (\d+)/.exec(says)!.map(Number)
      const fixed = readScene(scene(arrows, { camera: { azimuth, elevation } }))
      expect(arrowProblems(fixed.arrows, fixed.camera)).toEqual([])
    }
  })

  it("finds a pipe arrow that runs against its in or out name, and the way its fix line names clears it", () => {
    const line = stand.map((part) => (part.name === "Feed" ? { ...part, name: "Line" } : part))
    const codes = (arrow: Raw) =>
      figureProblems(readScene({ ...scene([]), parts: [...line, arrow] }), { tail: 0.2, dot: 0.18 })
        .filter(({ code }) => code === "figure-arrow-backward")
        .map(({ says }) => says)
    for (const name of ["Inlet flow", "Water out"]) {
      const found = ["forward", "back"].map((move) => codes({ name, kind: "arrow", on: "Line", move }))
      expect(found.filter((each) => each.length > 0)).toHaveLength(1)
      const [said] = found.find((each) => each.length > 0)!
      const flip = /move to "(\w+)"/.exec(said!)![1]
      expect(codes({ name, kind: "arrow", on: "Line", move: flip })).toEqual([])
    }
    expect(codes({ name: "Flow", kind: "arrow", on: "Line", move: "back" })).toEqual([])
    expect(codes({ name: "Flow", kind: "arrow", on: "Line", move: "forward" })).toEqual([])
    const drop = {
      name: "Top inlet",
      kind: "pipe",
      tone: "subject",
      radius: 3,
      points: [
        [0, -30, 100],
        [0, -30, 60],
      ],
    }
    const dropped = (move: string) =>
      figureProblems(
        readScene({ ...scene([]), parts: [...line, drop, { name: "In", kind: "arrow", on: "Top inlet", move }] }),
        { tail: 0.2, dot: 0.18 },
      ).filter(({ code }) => code === "figure-arrow-backward")
    expect(dropped("forward")).toEqual([])
    expect(dropped("back")).toHaveLength(1)
  })

  it("draws a ghost part as its outline only, so a label behind it still shows", () => {
    const parts = (tone: string) => [
      box("Base", [-60, -40, 0], [120, 80, 8], { tone: "base" }),
      box("Inner", [-10, -5, 8], [20, 10, 30], { tone: "lit" }),
      box("Front wall", [-30, 10, 8], [60, 4, 50], { tone }),
      box("Back wall", [-30, -20, 8], [60, 4, 50]),
      box("Side", [-40, -20, 8], [10, 34, 20]),
      box("Foot", [40, 20, 8], [10, 10, 10]),
    ]
    const sketchOf = (tone: string) => {
      const read = readScene({
        parts: parts(tone),
        pins: [{ on: "Inner", label: "Inside" }],
        camera: { azimuth: 80, elevation: 20 },
      })
      return sketchFigure(read, { ...room, labels: { ...labels, heights: [24] } })
    }
    expect(sketchOf("structure").callouts).toEqual([])
    const ghost = sketchOf("ghost")
    expect(
      ghost.pieces.filter(({ name }) => name.startsWith("Front wall")).every(({ look }) => look.fills.length === 0),
    ).toBe(true)
    expect(ghost.callouts.map(({ on }) => on)).toEqual(["Inner"])
  })

  it("draws 190 arrows within the layer cap and half the counted steps", () => {
    const ways = ["+x", "-y", "z", "+z"]
    const arrows = Array.from({ length: 190 }, (_, at) => ({
      name: `Arrow ${String(at + 1)}`,
      kind: "arrow",
      on: ["Slider", "Shaft", "Lid", "Feed"][at % 4]!,
      ...(at % 4 === 3 ? { move: "forward" } : at % 4 === 1 ? { turn: ways[at % 4] } : { move: ways[at % 4] }),
    }))
    const painted = paintFigure(readScene(scene(arrows)), room)
    expect(painted.fits).toBe(true)
    expect(painted.work).toBeLessThan(figureCaps.steps / 2)
  })
})
