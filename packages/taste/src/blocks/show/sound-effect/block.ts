import {
  type LayoutFrame,
  type Property,
  type TemplateNode,
  type TemplateProps,
  choice,
  columnFrame,
  counts,
  drawBlock,
  filled,
  fraction,
  originBox,
  plotFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  type SoundFill,
  type SoundPath,
  contoursOf,
  letterSound,
  soundCaps,
  soundFaces,
  soundFills,
} from "../../../families/sound/index.js"

type Fill = Exclude<NonNullable<TemplateProps["fills"]>[number], string>

const between = (low: number, high: number, fallback: number, meaning: string): Property<number> => ({
  type: `${meaning}, from ${String(low)} to ${String(high)}`,
  default: fallback,
  accepts: (value): value is number =>
    typeof value === "number" && Number.isFinite(value) && value >= low && value <= high,
})

const ink: Fill = { kind: "solid", color: { var: "text" } }
const paints: Readonly<Record<SoundFill, Fill>> = {
  ink,
  paper: { kind: "solid", color: { var: "background" } },
  tone: { kind: "solid", color: { var: "text" }, opacity: "{opacity.300}" },
  shade: { kind: "solid", color: { var: "text" }, opacity: "{opacity.650}" },
}
const facts = counts({ fine: 10_000, coarse: 1000, rough: 100, pathRoom: 4000, least: 1e-3 })
const rounding = [facts.fine, facts.coarse, facts.rough]
const defaults = counts({ slant: 6, grow: 1.25, jitter: 0.25, rim: 0.12, edge: 0.03 })
const lookOf = (kit: Kit) => ({
  room: kit.number("{sizing.sound.room}"),
  line: kit.number("{sizing.sound.line}"),
  turn: kit.number("{sizing.sound.turn}"),
  lift: kit.number("{sizing.sound.lift}"),
  swell: kit.number("{sizing.sound.swell}"),
})

const guidance = [
  "A sound effect is the noise of a panel drawn as big ink letters from real font outlines: impacts, whooshes, rumbles, drips and heartbeats. Write it in capitals; lowercase becomes capitals. Latin, Vietnamese with every mark, digits, hiragana, katakana and ! ? . , ~ - ' \" … ♥ ♪ draw.",
  "face Dela Gothic One is heavy and draws kana; Bangers is a hand-lettered comic face; Anton is tall and narrow for fast, thin sounds. Kana always draw in Dela Gothic One.",
  "Shape the sound: arc bends the line in degrees (positive bows up), slant leans letters in degrees (positive leans forward), grow sets the last letter's size as a multiple of the first (above 1 rushes at the reader, below 1 fades away), jitter shakes each letter's angle, height and size (0 still, 1 wild). direction down stacks the letters, as kana rumbles run.",
  "fill ink for loud sounds, paper for open letters with an ink line, tone or shade for quieter ones. rim is the paper border that lifts the letters off busy art, as a share of letter height; edge is the thin ink line around that border. Set rim 0 for letters drawn straight on paper.",
  "Size it with its box: the letters fill the box at their own shape. Put it at its source over the art, clear of faces and balloons, and turn it with the layer's rotation. A panel cuts whatever crosses its outline, slanted sides included, so keep the box inside it; for a loud sound that breaks the border, insert it on the slide above the panels.",
].join("\n\n")

const round = (value: number) => Math.round(value * facts.fine) / facts.fine

function layersOf(
  paths: readonly SoundPath[],
  place: (x: number, y: number) => readonly [number, number],
  k: number,
  height: number,
) {
  return paths.map((path): TemplateNode => {
    const points = contoursOf(path.d).flatMap((contour) =>
      contour.flatMap(({ points }) => points.map(([x, y]) => place(x, y))),
    )
    const [x0, y0] = [Math.min(...points.map(([x]) => x)), Math.min(...points.map(([, y]) => y))]
    const [w, h] = [
      Math.max(Math.max(...points.map(([x]) => x)) - x0, facts.least),
      Math.max(Math.max(...points.map(([, y]) => y)) - y0, facts.least),
    ]
    const d =
      rounding
        .map((by) => {
          const figure = (value: number) => {
            const text = String(Math.round(value * by) / by)
            return text.startsWith("0.") ? text.slice(1) : text.startsWith("-0.") ? `-${text.slice(2)}` : text
          }
          return contoursOf(path.d)
            .flatMap((contour) =>
              contour.map(({ kind, points: at }) => {
                const placed = at.map(([x, y]) => place(x, y))
                return kind + placed.map(([x, y]) => `${figure((x - x0) / w)} ${figure((y - y0) / h)}`).join(" ")
              }),
            )
            .join("")
        })
        .find((text) => text.length <= facts.pathRoom) ?? ""
    return drawBlock({
      type: "shape",
      name: path.name,
      props: {
        geometry: { kind: "path", d },
        plot: { x: [x0, x0 + w] as const, y: [round(height - y0 - h), round(height - y0)] as const },
        fills: path.fill === undefined ? [] : [paints[path.fill]],
        strokes: path.stroke === undefined ? [] : [paints[path.stroke]],
        stroke: { weight: round((path.width ?? 0) * k), align: "center", dash: "solid" },
      },
    })
  })
}

export const soundEffect = defineBlock({
  name: "sound-effect",
  evidence: ["A clip or a sequence of scenes"],
  layout: "plot",
  purpose: "Letter a comic or manga sound in big ink, such as BOOM or RẦM!",
  guidance,
  minimum: (_props, _form, kit) => ({
    w: kit.number("{sizing.sound.minimum.w}"),
    h: kit.number("{sizing.sound.minimum.h}"),
  }),
  props: {
    text: filled("BOOM!", "the sound, such as BOOM, RẦM! or ドドド, up to 24 letters"),
    face: choice(soundFaces, "Dela Gothic One"),
    fill: choice(soundFills, "ink"),
    direction: choice(["across", "down"] as const, "across"),
    arc: between(-soundCaps.arc, soundCaps.arc, 0, "degrees the line bends, positive bows up"),
    slant: between(
      -soundCaps.slant,
      soundCaps.slant,
      defaults.slant,
      "degrees the letters lean, positive leans forward",
    ),
    grow: between(soundCaps.fade, soundCaps.grow, defaults.grow, "the last letter's size as a multiple of the first"),
    jitter: fraction(defaults.jitter),
    rim: between(0, soundCaps.rim, defaults.rim, "the paper border as a share of letter height"),
    edge: between(0, soundCaps.edge, defaults.edge, "the ink line around the paper border as a share of letter height"),
  },
  variants: [],
  fitWidth: true,
  growsToMinimum: true,
  fitHeight: true,
  build: (props, kit, _form, width, height): LayoutFrame => {
    const sound = letterSound(props, lookOf(kit))
    const { x0, y0, x1, y1 } = sound.bounds
    const w = width ?? kit.number("{layout.region.sound.w}")
    const h = height ?? kit.number("{layout.region.sound.h}")
    const k = Math.min(w / (x1 - x0), h / (y1 - y0))
    const [left, top] = [(w - (x1 - x0) * k) / 2, (h - (y1 - y0) * k) / 2]
    const place = (x: number, y: number) => [round(left + (x - x0) * k), round(top + (y - y0) * k)] as const
    const plot = {
      box: originBox(w, h),
      sizing: { w: "fixed", h: "fixed" },
      x: { kind: "linear", min: 0, max: w },
      y: { kind: "linear", min: 0, max: h },
    } as const
    return columnFrame(
      "Sound effect block",
      { box: originBox(w, h), sizing: { w: "fixed", h: "fixed" }, align: "top-center" },
      [drawBlock(plotFrame("Sound effect", plot, layersOf(sound.paths, place, k, h)))],
    )
  },
})
