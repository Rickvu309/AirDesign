import {
  BlockPropertyError,
  type Property,
  choice,
  columnFrame,
  counts,
  drawBlock,
  list,
  originBox,
  plotFrame,
} from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { backdropCaps, inkBackdrop, nodesOf, settingNames } from "../../../families/backdrops/index.js"
import { isScript, scriptNames, scriptOf } from "../../../families/manga/index.js"

type Fields = Readonly<Record<string, string | number | readonly number[]>>

const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const camera: Property<Fields> = {
  type: "{ height: metres, turn: degrees, tilt: degrees, lens: mm, at: [x, y] }",
  default: {},
  accepts: (value): value is Fields => isObject(value),
}
const light: Property<number | (typeof scriptNames)[number]> = {
  type: `a compass direction in degrees, 0 ahead and 90 from the right, or a colour script: ${scriptNames.join(", ")}. A name paints that script and keeps the compass at 210`,
  default: 210,
  accepts: (value): value is number | (typeof scriptNames)[number] =>
    (typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= backdropCaps.turn) || isScript(value),
}
const objects: Property<readonly Fields[]> = {
  ...list<Fields>(
    {
      type: "{ kind, at, size, name, windows, door, front, wall, board, steps, every, lanes, crossing, grid, shape }",
      default: {},
      accepts: (value): value is Fields => isObject(value),
    },
    [],
    backdropCaps.objects,
  ),
  accepts: (value): value is readonly Fields[] => Array.isArray(value) && value.every(isObject),
}

const guidance = [
  "A backdrop draws a manga background in true perspective, inked with heavier lines near the camera and lighter lines far away, one side of each object in tone away from the light, and lit or dark windows by time. Set it behind the characters in a panel, the size of the panel.",
  "Pick a setting: street, alley, oldTown (shophouses with tiled roofs, shutters and lanterns over a narrow lane), shrine, classroom, bedroom, kitchen, livingRoom, cafe, workshop, corridor, rooftop, station, skyline, park, countryside, beach, forest or riverside, or none to build your own from objects. Objects you list join the setting.",
  "camera { height in metres above the ground: 0.3 for a worm's view, 1.6 for eye level, 10 to 40 for a bird's view; turn in degrees, positive to the right; tilt in degrees, positive up, 0 keeps verticals upright; lens in mm, 18 to 24 wide and dramatic, 35 to 50 calm; at: [x, y] }. The camera starts at [0, 0] looking along +y.",
  "World units are metres with x to the right, y away from the camera and z up; a person is 1.6 m tall. Each object is { kind, at: [x, y] or [x, y, z] at its lowest corner, size: [width, depth, height] }. Kinds: building { windows: [columns per 10 m, floors], front: the only face with windows, or every face when left out, door: near, far, left or right }, box, shelf { front }, desk, chair { front: the way it faces }, bed { front: the head end }, stairs { steps, rising along +y }, fence { size with depth 0 or width 0, every: bar spacing }, pole (wires run to the next pole), road { lanes, crossing: metres along it }, tiles { every }, tracks, lights { grid: [columns, rows], at their height }, cabinet { front: the face with doors }, stool, screen { front, grid: lattice [columns, rows] for paper doors or shutters }, roof { front: the ridge runs along this side }, awning { front: it slopes down toward this side }, pot, lantern and lamp (hang from the top of their box on a cord), lanterns { size [width, depth, drop], every: spacing along a sagging wire }, beams { every: roof trusses }, gate { a shrine gate across its wider side }, room { windows: [columns, rows], wall, door, board: the wall that holds each; the camera stands inside }, water, field { every: row spacing }, path, and shape { shape: a nature shape such as broadleaf-tree, pine-tree or bush, set upright and sized by its height, plus that shape's own parameters; a shape wider than it draws repeats across its width }.",
  "time is day, dusk or night: at dusk the sky takes a light tone; at night the sky goes dark, faces fall into tone and some windows light. A number for light is the compass direction the light comes from.",
  'light: "fire", "rain", "gate", "shadow", "dusk" or "day" paints that colour script over the setting: a sky or wall gradient, simpler shapes in the base hue, bokeh, fog and a vignette. rain draws fine diagonal rain. gate draws a glowing gate. Spot blacks are black. Leave light as a number and the ink drawing stays.',
].join("\n\n")

export const backdrop = defineBlock({
  name: "backdrop",
  evidence: ["A clip or a sequence of scenes"],
  layout: "plot",
  purpose: "Draw a manga background in perspective: a street, a room or a skyline, as editable ink and tone.",
  guidance,
  minimum: (_props, _form, kit) => ({
    w: kit.number("{sizing.backdrop.minimum.w}"),
    h: kit.number("{sizing.backdrop.minimum.h}"),
  }),
  props: {
    setting: choice(settingNames, "street"),
    camera,
    time: choice(["day", "dusk", "night"] as const, "day", { sunset: "dusk", evening: "dusk" }),
    light,
    objects,
  },
  variants: [],
  advice: "Split a busy scene into a backdrop and the characters in front of it.",
  fitWidth: true,
  fitHeight: true,
  build: (props, kit, _form, width, height) => {
    const w = width ?? kit.number("{layout.region.body.w}")
    const h = height ?? kit.number("{layout.region.body.h}")
    const lines = [
      kit.number("{sizing.backdrop.line.0}"),
      kit.number("{sizing.backdrop.line.1}"),
      kit.number("{sizing.backdrop.line.2}"),
      kit.number("{sizing.backdrop.line.3}"),
    ]
    const named = isScript(props.light) ? props.light : undefined
    const nodes = nodesOf(
      inkBackdrop(
        {
          ...props,
          light: typeof props.light === "number" ? props.light : counts({ rest: 210 }).rest,
          ...(named === undefined ? {} : { script: { name: named, ...scriptOf(named) } }),
        },
        w,
        h,
        lines,
      ),
      w,
      h,
    )
    if (nodes.length > backdropCaps.layers)
      throw new BlockPropertyError(
        "objects",
        `backdrop: this backdrop draws ${String(nodes.length)} layers and holds ${String(backdropCaps.layers)}: use fewer objects or windows`,
      )
    const plot = {
      box: originBox(w, h),
      sizing: { w: "fixed", h: "fixed" },
      x: { kind: "linear", min: 0, max: w },
      y: { kind: "linear", min: 0, max: h },
    } as const
    return columnFrame("Backdrop block", { box: originBox(w, h), sizing: { w: "fixed", h: "fixed" } }, [
      drawBlock(plotFrame("Backdrop", plot, nodes)),
    ])
  },
})
