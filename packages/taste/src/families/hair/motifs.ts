import type { Paint, Param, ShapeDef, Stroke, Values } from "../shapes/index.js"
import { band, crown, cuts, ridge, rig, stubble } from "./art.js"
import { ahoge, clump, cowlick, curl, flick, hime, nape, ringlet, sideburn, spikes, sweep, wet, wind } from "./locks.js"
import { bun, clip, link, ribbon, tassel, tie } from "./ties.js"

type Box = ShapeDef["box"]
type Lock = { readonly outline: string; readonly seams: string; readonly fly?: string }
type Point = (x: number, y: number) => Box
const number = (min: number, value: number, max: number): Param => ({ kind: "number", min, max, default: value })
const choice = (value: string, ...others: string[]): Param => ({
  kind: "choice",
  values: [value, ...others],
  default: value,
})
const flag: Param = { kind: "flag", default: true }
const ink = choice("black", "white", "tone")
const length = number(0.6, 1, 1.5)
const width = number(0.6, 1, 1.6)
const seed = number(0, 3, 99)
const bend = number(-0.4, 0, 0.4)
const paint = (v: Values[string] | undefined): Paint => (v === "white" ? "paper" : v === "tone" ? "tone" : "ink")
const round = (n: number) => Math.round(n * 100) / 100
const map = (path: string, point: Point) =>
  path.replace(/(^|[A-Z ])(-?\d{1,7}) (-?\d{1,7})/g, (_, lead: string, x: string, y: string) => {
    const [u, v] = point(Number(x), Number(y))
    return lead + String(round(u)) + " " + String(round(v))
  })
function shape(about: string, box: Box, params: ShapeDef["params"], draw: ShapeDef["draw"]): ShapeDef {
  return { about, category: "hair", box, params, draw }
}
function locks(name: string, art: Lock, values: Values, move: Point): Stroke[] {
  const fill = paint(values.ink)
  const d = map(art.outline, move)
  const strokes: Stroke[] = []
  if (fill === "tone") strokes.push({ name: name + " paper", d, fill: "paper" })
  strokes.push({ name, d, fill })
  if (fill !== "ink") strokes.push({ name: name + " outline", d, stroke: "ink", width: 1.4 })
  if (values.shine !== false)
    strokes.push({ name: name + " strands", d: map(art.seams, move), fill: fill === "ink" ? "paper" : "ink" })
  if (art.fly && values.loose !== false)
    strokes.push({ name: name + " flyaways", d: map(art.fly, move), stroke: "ink", width: 0.75 })
  return strokes
}
function lock(name: string, about: string, box: Box, art: Lock, params: ShapeDef["params"]) {
  return shape(about, box, { ...params, ink }, (v) =>
    locks(name, art, v, (x, y) => [
      x * Number(v.width ?? 1) + (Number(v.curl ?? 0) * y * y) / box[1],
      y * Number(v.length ?? 1) + (Number(v.bend ?? 0) * x * x) / box[0],
    ]),
  )
}
const fringe = {
  parted: cuts.ponytail,
  spiky: cuts.short,
  tousled: cuts.messyMedium,
  blunt: cuts.twinTails,
}
function tied(name: string, about: string, box: Box, art: typeof rig.pony) {
  return shape(about, box, { length, curl: bend, ink, loose: flag }, (v) =>
    locks(name, art, v, (x, y) => {
      const drop = y - art.level
      return [x - art.root + (Number(v.curl) * Math.max(0, drop) ** 2) / box[1], drop * Number(v.length)]
    }),
  )
}

export const shapes: Readonly<Record<string, ShapeDef>> = {
  "hair-clump": lock("Lock", "One tapered lock with a split tip, anchored at its root", [32, 100], clump, {
    length,
    curl: bend,
    width,
    loose: flag,
  }),
  "hair-strand": shape(
    "One fine strand that swells in the middle and falls to a point",
    [25, 100],
    { length, curl: number(-0.6, 0.24, 0.6), weight: number(0.4, 1.8, 5), ink: choice("black", "white") },
    (v) => {
      const c = Number(v.curl) * 100
      const w = Number(v.weight)
      const p = (x: number, y: number) => String(round(x)) + " " + String(round(y * Number(v.length)))
      const to = [p(c + w, 27), p(-c + w / 2, 76), p(0, 100)]
      const from = [p(-c - w / 2, 76), p(c - w, 27), p(0, 0)]
      return [{ name: "Strand", fill: paint(v.ink), d: "M0 0C" + to.join(" ") + "C" + from.join(" ") + "Z" }]
    },
  ),
  bangs: shape(
    "A fringe above the eyes with short locks on either side",
    [84, 75],
    { style: choice("parted", "spiky", "tousled", "blunt"), length, ink, glints: flag, loose: flag },
    (v) => {
      const cut = fringe[v.style as keyof typeof fringe]
      return locks(
        "Bangs",
        {
          outline: crown + "Q41 10 38 16L37 1" + cut.fringe + "L-38 16Q-41 10 -41 1Z",
          seams: cut.seams + (v.glints && v.ink === "black" ? map(band, (x, y) => [Math.round(x * 0.86), y - 4]) : ""),
          fly: cut.fly,
        },
        v,
        (x, y) => [x, (y + 55) * Number(v.length)],
      )
    },
  ),
  ahoge: lock("Ahoge", "A single loop of unruly hair rising above the crown", [76, 60], ahoge, {
    length,
    width,
    loose: flag,
  }),
  "highlight-band": shape(
    "A broken band of tapered glints to lay over dark hair",
    [70, 20],
    { arc: number(-0.5, 0, 0.5), width, ink: choice("white", "black") },
    (v) => [
      {
        name: "Hair glints",
        d: map(band, (x, y) => [x * Number(v.width), y + 31 + (Number(v.arc) * x * x) / 35]),
        fill: paint(v.ink),
      },
    ],
  ),
  "braid-link": lock("Braid link", "A pair of crossing locks for building up a plait", [42, 48], link, {
    length,
    width,
    loose: flag,
  }),
  "ponytail-tie": lock("Hair elastic", "A loop of elastic wrapped three times around gathered hair", [78, 36], tie, {
    width,
    bend,
    loose: flag,
  }),
  "hair-tip-flick": lock("Flick", "Split ends that curl out from a bob or a short lock", [57, 56], flick, {
    length,
    curl: bend,
    loose: flag,
  }),
  "side-swept-bangs": lock("Swept fringe", "A long diagonal fringe that brushes across one eye", [102, 59], sweep, {
    length,
    width,
    loose: flag,
  }),
  "hime-fringe": lock("Hime fringe", "A blunt fringe with two square cheek-length sidelocks", [86, 64], hime, {
    length,
    width,
    loose: flag,
  }),
  ringlet: lock("Ringlet", "A corkscrew curl with one lock winding behind the next", [51, 101], ringlet, {
    length,
    width,
    curl: bend,
    loose: flag,
  }),
  "wet-strands": lock("Wet locks", "Wet locks that cling together and split into points on the cheek", [54, 96], wet, {
    length,
    width,
    curl: bend,
    loose: flag,
  }),
  "windblown-tips": lock("Blown tips", "A fan of layered tips swept sideways by a gust", [119, 53], wind, {
    width,
    bend,
    loose: flag,
  }),
  "hair-clip": shape(
    "A shiny snap clip with a tapered inner tongue",
    [87, 28],
    { width, crossed: { kind: "flag", default: false }, ink },
    (v) => {
      const bar = (sign: number) => {
        const move: Point = (x, y) => [x * Number(v.width), y + (sign * x) / 3]
        return [
          ...locks("Clip", clip, { ...v, shine: false }, move),
          { name: "Clip recess", d: map(clip.seams, move), fill: v.ink === "white" ? "ink" : "paper" },
          { name: "Clip tongue", d: map(clip.detail, move), fill: v.ink === "white" ? "paper" : "ink" },
          { name: "Clip glint", d: map(clip.spark, move), fill: v.ink === "white" ? "ink" : "paper" },
        ] as const
      }
      return v.crossed ? [...bar(-1), ...bar(1)] : bar(0)
    },
  ),
  "hair-bun": lock("Bun", "A wound knot with overlapping locks and loose wisps at the rim", [88, 70], bun, {
    width,
    loose: flag,
  }),
  cowlick: lock("Cowlick", "A short tuft that breaks the hairline and stands on end", [81, 44], cowlick, {
    length,
    width,
    loose: flag,
  }),
  "stubble-edge": shape(
    "Short broken strokes fading down from a shaved hairline",
    [70, 18],
    { seed, length, bend, ink: choice("black", "white") },
    (v) => {
      const half = (sign: number) =>
        map(stubble, (x, y) => {
          const jitter = Math.sin((x + sign) * 31 + Number(v.seed) * 29)
          return [
            sign * (x + 3) + jitter,
            (y + 19) * Number(v.length) * (1 + jitter / 5) + (Number(v.bend) * x * x) / 38,
          ]
        })
      return [{ name: "Stubble", d: half(1) + half(-1), fill: paint(v.ink) }]
    },
  ),
  sideburn: lock("Sideburn", "A narrow temple lock curving in front of the ear", [34, 74], sideburn, {
    length,
    width,
    curl: bend,
  }),
  "nape-tuft": lock("Nape", "Short uneven locks that close the hairline behind the neck", [78, 49], nape, {
    length,
    width,
    loose: flag,
  }),
  "hair-part": shape(
    "A parting with fine rays that fan out from the crown",
    [64, 38],
    { width, length, ink: choice("black", "white"), seed },
    (v) => [
      {
        name: "Crown rays",
        d: map(
          ridge +
            cuts.ponytail.seams +
            "M-3 -48Q-20 -42 -31 -19Q-21 -36 -3 -48ZM4 -47Q-7 -39 -9 -30Q-8 -41 4 -47ZM9 -46Q22 -42 28 -27Q16 -41 9 -46ZM9 -42L18 -30L14 -32ZM-17 -41Q-28 -38 -33 -25Q-28 -41 -17 -41Z",
          (x, y) => [x * Number(v.width) + ((y + 53) * Math.sin(Number(v.seed) * 7)) / 5, (y + 53) * Number(v.length)],
        ),
        fill: paint(v.ink),
      },
    ],
  ),
  ponytail: tied("Ponytail", "A tied tail falling in loose locks from its knot", [68, 143], rig.pony),
  braid: tied("Braid", "A long woven plait with alternating seams and a bound end", [25, 122], rig.plait),
  "loose-curl": lock("Curl", "An open S curl with a hooked end falling beside the face", [54, 88], curl, {
    width,
    length,
    curl: bend,
    loose: flag,
  }),
  "hair-ribbon": lock("Ribbon", "A folded bow with pointed tails to tie around a bun or plait", [106, 74], ribbon, {
    width,
    length,
    loose: flag,
  }),
  "hair-spikes": lock("Spikes", "A jagged ridge of rising locks to break up a short cut", [100, 68], spikes, {
    width,
    length,
    loose: flag,
  }),
  "braid-tassel": lock("Braid end", "Short splayed locks fanning out below the tie on a braid", [62, 67], tassel, {
    width,
    length,
    curl: bend,
    loose: flag,
  }),
}
