import { pathLimit, pathSegments } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { BlockPropertyError } from "../../../tree/index.js"
import { backdropCaps, inkBackdrop, nodesOf, settingNames } from "../../../families/backdrops/index.js"
import { scriptOf } from "../../../families/manga/index.js"
import { backdrop } from "./block.js"

const lines = [2.4, 1.5, 1, 0.6]
type Props = Parameters<typeof inkBackdrop>[0]
const props = (more: Partial<Props> = {}): Props => ({
  setting: "street",
  camera: {},
  time: "day",
  light: 210,
  objects: [],
  ...more,
})

const refusal = (more: Partial<Props>) => {
  try {
    inkBackdrop(props(more), 600, 400, lines)
  } catch (error) {
    if (error instanceof BlockPropertyError) return `${error.field}: ${error.message}`
    throw error
  }
  return "accepted"
}

describe("backdrop block", () => {
  it("paints a colour script and leaves a numbered light as ink", () => {
    const rain = scriptOf("rain")
    const theme = styles.find(({ id }) => id === "neutral")!.theme
    const size = formats[0]!.size
    const room = { w: 640, h: 480 }
    const coloured = block("backdrop", { setting: "street", light: "rain" }, { theme, size, room })
    const ink = block("backdrop", { setting: "street", light: 210 }, { theme, size, room })
    expect(JSON.stringify(coloured)).toContain(rain.skyTop)
    expect(JSON.stringify(ink)).not.toContain(rain.skyTop)
    expect(backdrop.props.light.accepts("gate")).toBe(true)
    expect(backdrop.props.light.accepts("ink")).toBe(false)
  })

  it.each(settingNames.filter((name) => name !== "none"))(
    "draws %s at worm, eye and bird height, day and night, within the layer cap",
    (setting) => {
      for (const time of ["day", "night"] as const)
        for (const camera of [{ height: 0.3, tilt: 14 }, { height: 1.6 }, { height: 2.2, tilt: -38 }]) {
          const layers = inkBackdrop(props({ setting, time, camera }), 600, 400, lines)
          expect(layers.length).toBeGreaterThan(3)
          expect(layers.length).toBeLessThan(backdropCaps.layers)
        }
    },
  )

  it("keeps every drawn point inside the box", () => {
    const layers = inkBackdrop(props({ camera: { height: 0.3, turn: 30, tilt: 10, lens: 18 } }), 300, 500, lines)
    const points = layers.flatMap(({ rings }) => rings.flatMap(({ points }) => points))
    expect(points.every(([x, y]) => x >= -1e-6 && x <= 300 + 1e-6 && y >= -1e-6 && y <= 500 + 1e-6)).toBe(true)
  })

  it("weights near lines heavier than far lines", () => {
    const weights = inkBackdrop(props(), 600, 400, lines).flatMap(({ fill, weight }) =>
      fill === undefined && weight !== undefined ? [weight] : [],
    )
    expect(Math.max(...weights)).toBeGreaterThan(2 * Math.min(...weights))
  })

  it("darkens the sky at night outdoors and leaves a room without one", () => {
    expect(inkBackdrop(props({ time: "night" }), 600, 400, lines).some(({ name }) => name === "Sky")).toBe(true)
    expect(
      inkBackdrop(props({ setting: "bedroom", time: "night" }), 600, 400, lines).some(({ name }) => name === "Sky"),
    ).toBe(false)
  })

  it("tones the sky at dusk outdoors and draws everything under it as by day", () => {
    const named = (time: Props["time"]) => inkBackdrop(props({ time }), 600, 400, lines)
    const dusk = named("dusk")
    expect(dusk.find(({ name }) => name === "Sky")).toMatchObject({ fill: "tone" })
    expect(named("night").find(({ name }) => name === "Sky")).toMatchObject({ fill: "shade" })
    expect(dusk.filter(({ name }) => name !== "Sky")).toEqual(named("day"))
  })

  it("builds a scene from objects alone", () => {
    const layers = inkBackdrop(
      props({
        setting: "none",
        objects: [
          { kind: "building", at: [-6, 10], size: [10, 8, 20], windows: [4, 6], door: "near" },
          { kind: "stairs", at: [3, 4], size: [1.2, 3, 1.8], steps: 8 },
          { kind: "pole", at: [4, 2] },
          { kind: "pole", at: [4, 18] },
        ],
      }),
      600,
      400,
      lines,
    )
    expect(layers.map(({ name }) => name)).toEqual(expect.arrayContaining(["Building 1 paper", "Stairs 2 paper"]))
  })

  it("refuses what it cannot draw, naming the field", () => {
    expect(refusal({ camera: { height: 0 } })).toBe(
      "camera.height: backdrop: give camera.height as a number from 0.05 to 500",
    )
    expect(refusal({ camera: { tilt: 90 } })).toMatch(/^camera\.tilt:/)
    expect(refusal({ camera: { zoom: 2 } })).toMatch(/^camera\.zoom:/)
    expect(refusal({ objects: [{ kind: "tree", at: [0, 5] }] })).toMatch(/^objects\[0\]\.kind: .*building/)
    expect(refusal({ objects: [{ kind: "box", at: [0, 5], size: [1, 0, 1] }] })).toMatch(/^objects\[0\]\.size:/)
    expect(refusal({ objects: [{ kind: "building", at: [0, 5], windows: [0, 3] }] })).toMatch(/^objects\[0\]\.windows:/)
    expect(refusal({ objects: [{ kind: "box", at: [0, 5], colour: "red" }] })).toMatch(/^objects\[0\]\.colour:/)
    expect(
      refusal({ setting: "none", objects: [{ kind: "building", name: "Home", at: [-5, -5], size: [10, 10, 10] }] }),
    ).toBe(`camera: backdrop: the camera stands inside "Home"; move camera.at or change its height`)
    expect(
      refusal({ setting: "none", objects: Array.from({ length: 161 }, () => ({ kind: "box", at: [0, 5] })) }),
    ).toMatch(/^objects:/)
  })
})

describe("backdrop layers", () => {
  it.each(["day", "night"] as const)(
    "pales a %s tone with the layer's opacity, which the panel shows, never the fill's",
    (time) => {
      const nodes = nodesOf(inkBackdrop(props({ time }), 600, 400, lines), 600, 400)
      const fills = nodes.flatMap(({ props: drawn }) => (drawn?.fills ?? []) as readonly Record<string, unknown>[])
      expect(fills.filter((fill) => "opacity" in fill)).toEqual([])
      expect(nodes.some(({ props: drawn }) => drawn?.opacity !== undefined)).toBe(true)
    },
  )

  it.each(settingNames.filter((name) => name !== "none"))("gives every %s layer its own name", (setting) => {
    for (const time of ["day", "night"] as const) {
      const names = nodesOf(inkBackdrop(props({ setting, time }), 600, 400, lines), 600, 400).map(({ name }) => name)
      expect(new Set(names).size).toBe(names.length)
    }
  })

  it.each(settingNames.filter((name) => name !== "none"))(
    "places every %s layer on whole units inside the panel, so the browser and the PDF draw its lines alike",
    (setting) => {
      const [w, h] = [1680, 680]
      for (const { props: drawn } of nodesOf(inkBackdrop(props({ setting }), w, h, lines), w, h)) {
        const { x, y } = drawn?.plot as { readonly x: readonly [number, number]; readonly y: readonly [number, number] }
        expect([...x, ...y].every(Number.isInteger)).toBe(true)
        expect(x[0] >= 0 && x[1] <= w && y[0] >= 0 && y[1] <= h).toBe(true)
      }
    },
  )
})

describe("backdrop crop and calm", () => {
  const strokes = (setting: Props["setting"], w: number, h: number) =>
    inkBackdrop(props({ setting }), w, h, lines).filter(({ fill }) => fill === undefined)

  it.each(["street", "alley", "rooftop", "skyline"] as const)(
    "leaves no %s edge lying along the crop and no stray dot",
    (setting) => {
      const [w, h] = [1680, 680]
      const on = (a: number, b: number, edge: number) => Math.abs(a - edge) < 0.5 && Math.abs(b - edge) < 0.5
      for (const { rings, weight } of strokes(setting, w, h))
        for (const { points } of rings) {
          expect(
            points.every(
              ([x, y]) =>
                x >= weight! / 2 - 1e-6 &&
                x <= w - weight! / 2 + 1e-6 &&
                y >= weight! / 2 - 1e-6 &&
                y <= h - weight! / 2 + 1e-6,
            ),
          ).toBe(true)
          const length = points
            .slice(1)
            .reduce((sum, [x, y], at) => sum + Math.hypot(x - points[at]![0], y - points[at]![1]), 0)
          expect(length).toBeGreaterThan(1.5)
          for (let at = 1; at < points.length; at++) {
            const [[ax, ay], [bx, by]] = [points[at - 1]!, points[at]!]
            expect(on(ax, bx, 0) || on(ax, bx, w) || on(ay, by, 0) || on(ay, by, h)).toBe(false)
          }
        }
    },
  )

  it("lays the road in a light tone with thin crossing outlines", () => {
    const layers = inkBackdrop(props(), 600, 400, lines)
    const scale = Math.hypot(600, 400) / 700
    expect(layers.some(({ name, fill }) => name === "Road haze" && fill === "haze")).toBe(true)
    expect(layers.every(({ fill, weight }) => fill === undefined || weight === undefined)).toBe(true)
    const heavy = (more: Record<string, unknown>) =>
      inkBackdrop(
        props({ setting: "none", objects: [{ kind: "road", at: [-3.5, -5], size: [7, 30], lanes: 1, ...more }] }),
        600,
        400,
        lines,
      )
        .filter(({ fill, weight }) => fill === undefined && weight! > lines[2]! * scale + 1e-9)
        .flatMap(({ rings }) => rings.flatMap(({ points }) => points)).length
    expect(heavy({ crossing: 7 })).toBe(heavy({}))
  })

  it.each(["street", "alley", "rooftop", "station", "skyline"] as const)(
    "keeps every %s fill by day at the 20% wall tone or lighter",
    (setting) => {
      const fills = inkBackdrop(props({ setting }), 600, 400, lines).flatMap(({ fill }) =>
        fill === undefined ? [] : [fill],
      )
      const light = new Set(["paper", "haze", "mist"])
      expect(fills.filter((fill) => !light.has(fill))).toEqual([])
    },
  )

  it("frames near windows at the thin weight, never heavier", () => {
    const scale = Math.hypot(600, 400) / 700
    const heavy = (more: Record<string, unknown>) =>
      inkBackdrop(
        props({
          setting: "none",
          objects: [{ kind: "building", at: [-14, 2], size: [10, 12, 12], front: "right", ...more }],
        }),
        600,
        400,
        lines,
      )
        .filter(({ fill, weight }) => fill === undefined && weight! > lines[2]! * scale + 1e-9)
        .flatMap(({ rings }) => rings.flatMap(({ points }) => points)).length
    expect(heavy({ windows: [4, 4] })).toBe(heavy({}))
  })

  it("lays paper under every toned window so it never darkens with the wall behind it", () => {
    const layers = inkBackdrop(
      props({
        setting: "none",
        light: 90,
        objects: [{ kind: "building", at: [-5, 8], size: [10, 6, 9], windows: [4, 3], front: "near" }],
      }),
      600,
      400,
      lines,
    )
    const ringsOf = (paint: string) => layers.filter(({ fill }) => fill === paint).flatMap(({ rings }) => rings)
    const papers = new Set(ringsOf("paper").map(({ points }) => JSON.stringify(points)))
    const windows = [...ringsOf("haze"), ...ringsOf("mist")]
    expect(windows.length).toBeGreaterThan(0)
    expect(windows.filter(({ points }) => !papers.has(JSON.stringify(points)))).toEqual([])
  })

  it("draws no frames on the farthest windows", () => {
    const tower = { kind: "building", at: [-5, 80], size: [10, 10, 30] }
    const strokes = (more: Record<string, unknown>) =>
      inkBackdrop(props({ setting: "none", objects: [{ ...tower, ...more }] }), 600, 400, lines)
        .filter(({ fill }) => fill === undefined)
        .flatMap(({ rings }) => rings).length
    expect(strokes({ windows: [4, 8] })).toBe(strokes({}))
  })
})

describe("outdoor backdrops", () => {
  const outdoor = ["park", "countryside", "beach", "forest", "riverside"] as const
  const named = (layers: ReturnType<typeof inkBackdrop>) => layers.map(({ name }) => name)
  const heightOf = (layers: ReturnType<typeof inkBackdrop>, name: string) => {
    const ys = layers
      .filter((layer) => layer.name.startsWith(name))
      .flatMap(({ paths }) =>
        (paths ?? []).flatMap((d) => (d.match(/-?[\d.]{1,12}/g) ?? []).map(Number).filter((_, at) => at % 2 === 1)),
      )
    return Math.max(...ys) - Math.min(...ys)
  }

  it.each(outdoor)("draws %s in landscape and portrait panels within the block's layer cap", (setting) => {
    for (const [w, h] of [
      [600, 400],
      [400, 600],
    ] as const)
      for (const camera of [{ height: 0.3, tilt: 14 }, { height: 1.6 }]) {
        const nodes = nodesOf(inkBackdrop(props({ setting, camera }), w, h, lines), w, h)
        expect(nodes.length).toBeLessThan(backdropCaps.layers)
      }
  })

  it("draws trees and ground from nature shapes, not city buildings", () => {
    const ends = (setting: (typeof outdoor)[number], ...parts: readonly string[]) => {
      const names = named(inkBackdrop(props({ setting }), 600, 400, lines))
      return parts.every((part) => names.some((name) => name.endsWith(part)))
    }
    expect(ends("park", " crown", " limbs", " haze")).toBe(true)
    expect(ends("countryside", " haze", " culms", " mountain")).toBe(true)
    expect(ends("beach", " fronds", " haze")).toBe(true)
    expect(ends("forest", " tiers", " leaflets")).toBe(true)
    expect(ends("riverside", " strands", " reeds", " haze")).toBe(true)
    for (const setting of outdoor)
      expect(named(inkBackdrop(props({ setting }), 600, 400, lines)).some((name) => name.startsWith("Left 1"))).toBe(
        false,
      )
  })

  it.each(settingNames.filter((name) => name !== "none"))(
    "keeps every %s path within the editor's path limit",
    (setting) => {
      for (const { props: drawn } of nodesOf(inkBackdrop(props({ setting }), 600, 960, lines), 600, 960)) {
        const { d } = drawn?.geometry as { readonly d: string }
        const cost = pathSegments(d, true).reduce(
          (sum, { kind }) => sum + (kind === "cubic" ? 48 : kind === "close" ? 1 : 16),
          0,
        )
        expect(cost).toBeLessThanOrEqual(pathLimit)
      }
    },
  )

  it("keeps every shape point inside the panel", () => {
    for (const setting of outdoor) {
      const layers = inkBackdrop(
        props({ setting, camera: { height: 0.3, turn: 20, tilt: 10, lens: 18 } }),
        300,
        500,
        lines,
      )
      const numbers = layers.flatMap(({ paths }) =>
        (paths ?? []).flatMap((d) => (d.match(/-?[\d.]{1,12}/g) ?? []).map(Number)),
      )
      expect(numbers.length).toBeGreaterThan(0)
      expect(numbers.every((n, at) => n >= -0.01 && n <= (at % 2 === 0 ? 300 : 500) + 0.01)).toBe(true)
    }
  })

  it("sets a shape in perspective: twice as far draws half as tall", () => {
    const tree = (y: number) =>
      inkBackdrop(
        props({
          setting: "none",
          objects: [{ kind: "shape", name: "Oak", shape: "broadleaf-tree", at: [-2, y], size: [4, 1, 8] }],
        }),
        600,
        400,
        lines,
      )
    expect(heightOf(tree(20), "Oak") / heightOf(tree(40), "Oak")).toBeCloseTo(2, 0)
  })

  it("passes a shape's own parameters through and turns it to face the light", () => {
    const pine = (light: number, lean: number) =>
      inkBackdrop(
        props({
          setting: "none",
          light,
          objects: [{ kind: "shape", name: "Pine", shape: "pine-tree", at: [-2, 12], size: [4, 1, 6], lean, seed: 4 }],
        }),
        600,
        400,
        lines,
      ).flatMap(({ paths }) => paths ?? [])
    expect(pine(270, 0.8)).not.toEqual(pine(270, -0.8))
    expect(pine(270, 0.8)).not.toEqual(pine(90, 0.8))
  })

  it("fades far shapes into tone and repeats a wide one across its width", () => {
    const far = inkBackdrop(
      props({
        setting: "none",
        objects: [{ kind: "shape", name: "Woods", shape: "tree-line", at: [-150, 200], size: [300, 4, 20] }],
      }),
      600,
      400,
      lines,
    ).filter(({ name }) => name.startsWith("Woods"))
    expect(far.some(({ fill }) => fill === "ink")).toBe(false)
    expect(Math.max(...far.map(({ paths }) => paths?.length ?? 0))).toBeGreaterThan(1)
  })

  it.each([
    ["water", "Pond haze"],
    ["field", "Paddy haze"],
    ["path", "Lane paper"],
  ] as const)("draws %s ground", (kind, layer) => {
    const name = layer.split(" ")[0]!
    const layers = inkBackdrop(
      props({ setting: "none", objects: [{ kind, name, at: [-4, 2], size: [8, 20] }] }),
      600,
      400,
      lines,
    )
    expect(named(layers)).toContain(layer)
  })

  it("refuses an unknown shape or shape parameter, naming the field", () => {
    expect(refusal({ objects: [{ kind: "shape", shape: "oak", at: [0, 5] }] })).toMatch(
      /^objects\[0\]\.shape: backdrop: give shape as a nature shape such as .*broadleaf-tree/,
    )
    expect(refusal({ objects: [{ kind: "shape", shape: "pine-tree", at: [0, 5], leaves: 3 }] })).toMatch(
      /^objects\[0\]\.leaves: backdrop: pine-tree has no leaves\./,
    )
    expect(refusal({ objects: [{ kind: "shape", shape: "pine-tree", at: [0, 5], lean: 4 }] })).toMatch(
      /^objects\[0\]\.lean: backdrop: lean takes a number from -1 to 1\./,
    )
  })
})
