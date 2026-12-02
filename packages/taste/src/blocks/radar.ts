import { BlockPropertyError, keysOf, names, type Point, reference, series, text, counts } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import type { LegendAnchor } from "../parts/legend.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 8, rings: 4, spokeLabelClearance: 2 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const unit = { kind: "linear", min: 0, max: 1 } as const
const middle = 1 / 2
const keyLine = [
  [0, middle],
  [1, middle],
] satisfies readonly Point[]
type Side = "left" | "right" | "above" | "below"
type LabelBox = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type ProfileAnchor = LegendAnchor & { readonly box: LabelBox }

function labelBox(x: number, y: number, w: number, h: number, side: Side, gap: number): LabelBox {
  return {
    x: side === "left" ? x - w - gap : side === "right" ? x + gap : x - w / 2,
    y: side === "above" ? y - h - gap : side === "below" ? y + gap : y - h / 2,
    w,
    h,
  }
}

const overlaps = (a: LabelBox, b: LabelBox) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

const distanceBetween = (a: LabelBox, b: LabelBox) =>
  Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h))

function crossesLabel(a: Point, b: Point, box: LabelBox): boolean {
  const first = Math.max(box.y, Math.min(a[1], b[1]))
  const last = Math.min(box.y + box.h, Math.max(a[1], b[1]))
  if (first > last) return false
  const xAt = (y: number) => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])
  const [from, to] = a[1] === b[1] ? [a[0], b[0]] : [xAt(first), xAt(last)]
  return Math.min(from, to) < box.x + box.w && Math.max(from, to) > box.x
}

const advice = "Use aligned bars or a dot plot for more criteria or scores on different scales."

export const radar = defineBlock({
  name: "radar",
  need: "prove",
  purpose: "Compare profiles on an ordered set of criteria that share one score scale.",
  guidance:
    "List related criteria next to each other in clockwise order. Give one score per criterion, using the same scale throughout, and null for an unavailable score. Split extra profiles into panels with the same spoke order and scale.",
  layout: "plot",
  minimum: { w: "{sizing.radar.minimum.w}", h: "{sizing.radar.minimum.h}" },
  props: {
    title: text("North leads on follow-up and referral closure", titleMeaning),
    subtitle: text("Care pathway audit scores, East Wharf clinics, 2025", subtitleMeaning),
    criteria: names(
      ["Appointment access", "Intake", "Assessment", "Follow-up", "Referral closure", "Discharge"],
      { min: rules.fewest, max: rules.most },
      `different criteria in clockwise order. ${advice}`,
    ),
    profiles: series(
      [
        ["North", [72, 82, 78, 88, 78, 73]],
        ["South", [80, 72, 79, 58, 48, 64]],
      ],
      { min: 1, max: 2 },
      "one or two [profile, scores] pairs. Split extra profiles into panels with the same scale",
    ),
    scaleMax: reference(100, "the positive maximum score shared by every criterion"),
  },
  variants: [],
  forms: ["default", "legend"],
  advice,
  build: ({ title, subtitle, criteria, profiles, scaleMax }, kit, form) => {
    if (
      scaleMax === null ||
      scaleMax <= 0 ||
      profiles.some(
        ([, scores]) =>
          scores.length !== criteria.length ||
          scores.some((score) => score !== null && (score < 0 || score > scaleMax)),
      )
    )
      throw new BlockPropertyError(
        "profiles",
        `radar: give one score per criterion on the common scale from zero to its stated maximum. ${advice}`,
      )

    const angles = criteria.map((_, at) => (2 * Math.PI * at) / criteria.length)
    const diameter = kit.number("{sizing.radar.dialDiameter}")
    const widthShare = diameter / kit.number("{sizing.radar.dial.w}")
    const heightShare = diameter / kit.number("{sizing.radar.dial.h}")
    const spot = (angle: number, share: number): Point => [
      (1 + Math.cos(angle) * share * widthShare) / 2,
      (1 + Math.sin(angle) * share * heightShare) / 2,
    ]
    const [left, top] = [(1 - widthShare) / 2, (1 - heightShare) / 2]
    const [right, bottom] = [1 - left, 1 - top]
    const inside = { plot: { x: [left, right], y: [top, bottom] } } as const
    const close = (track: readonly (Point | null)[]) =>
      [...track, track[0] ?? null].map((point): Point | null =>
        point === null ? null : [(point[0] - left) / (right - left), (point[1] - top) / (bottom - top)],
      )
    const keys = keysOf(criteria)
    const profileKeys = keysOf(profiles.map(([name]) => name))
    const missing = profiles.flatMap(([name, scores]) =>
      scores.flatMap((score, at) => (score === null ? [`${name}: ${criteria[at]!} score unavailable.`] : [])),
    )

    const dialWidth = kit.number("{sizing.radar.dial.w}")
    const dialHeight = kit.number("{sizing.radar.dial.h}")
    const labelGap = kit.number("{sizing.radar.profileLabelGap}")
    const spokeGap = kit.number("{part.spoke-axis.gap}")
    const clearance = kit.number("{sizing.radar.profileClearance}")
    const labelReach = kit.number("{sizing.radar.profileLabelReach}")
    const spokes = angles.map((angle, at) => {
      const [x, y] = spot(angle, 1)
      const across = Math.abs(Math.cos(angle)) >= Math.abs(Math.sin(angle)) - Number.EPSILON
      const side: Side = across ? (x < middle ? "left" : "right") : y < middle ? "above" : "below"
      const labelX = across ? (x < middle ? left : right) : x
      const labelY = across ? y : y < middle ? top : bottom
      const text = criteria[at]!
      const { w, h } = kit.labelSize(text)
      return {
        name: `Criterion: ${keys[at]!}`,
        text,
        x,
        y,
        side,
        labelX,
        labelY,
        box: labelBox(labelX * dialWidth, labelY * dialHeight, w, h, side, spokeGap),
      }
    })
    const entries = profiles.map(([words], at) => ({
      part: "line" as const,
      words,
      props: { points: keyLine, on: at === 0 ? "page" : "comparison", dash: at === 0 ? "solid" : "dash" },
    }))
    const tracks = profiles.map(([, scores]) =>
      scores.map((score, at) => (score === null ? null : spot(angles[at]!, score / scaleMax))),
    )
    const rings = Array.from({ length: rules.rings }, (_, at) =>
      angles.map((angle) => spot(angle, (at + 1) / rules.rings)),
    )
    const pixels = ([x, y]: Point): Point => [x * dialWidth, y * dialHeight]
    const edges = [...rings, ...tracks].flatMap((track) =>
      track.flatMap((a, at) => {
        const b = track[(at + 1) % track.length]
        return a === null || b == null ? [] : [[pixels(a), pixels(b)] as const]
      }),
    )
    const points = tracks.flatMap((track) => track.filter((point) => point !== null))
    const candidates = profiles.map(([words, scores], at) => {
      const strongest = Math.max(0, ...scores.map((score) => score ?? 0))
      const spoke = scores.indexOf(strongest)
      const point = tracks[at]?.[spoke]
      if (strongest === 0 || point == null) return []
      const [x, y] = point
      const px = x * dialWidth
      const py = y * dialHeight
      const nearOther = tracks.some(
        (track, i) =>
          i !== at &&
          track.some(
            (other) =>
              other !== null && Math.hypot((other[0] - x) * dialWidth, (other[1] - y) * dialHeight) < clearance,
          ),
      )
      if (nearOther) return []
      const side = x < middle ? "left" : "right"
      const text = `**${words}**`
      const { w, h } = kit.labelSize(text)
      const labelX = px + (side === "left" ? -clearance : clearance) / 2
      const away = y > middle ? 1 : -1
      return [away, -away].flatMap<ProfileAnchor>((direction) => {
        const labelY = py + direction * labelReach
        const box = labelBox(labelX, labelY, w, h, side, labelGap)
        if (
          box.x < 0 ||
          box.x + box.w > dialWidth ||
          box.y < 0 ||
          box.y + box.h > dialHeight ||
          Math.hypot(labelX - px, Math.max(0, labelReach - h / 2)) > h ||
          spokes.some((item) => distanceBetween(box, item.box) < rules.spokeLabelClearance * Math.max(h, item.box.h)) ||
          edges.some(([a, b]) => crossesLabel(a, b, box)) ||
          points.some(([pointX, pointY]) =>
            overlaps(box, {
              x: pointX * dialWidth - clearance,
              y: pointY * dialHeight - clearance,
              w: 2 * clearance,
              h: 2 * clearance,
            }),
          )
        )
          return []
        return [
          {
            box,
            place: { plot: { x: labelX / dialWidth, y: 1 - labelY / dialHeight } },
            side,
            text,
            ...(at === 0 ? { emphasis: "emphasised" } : {}),
            w: side === "left" ? labelX - labelGap : dialWidth - labelX - labelGap,
            h: 2 * Math.min(labelY, dialHeight - labelY),
          },
        ]
      })
    })
    const [first, second] = candidates
    const groups = (first ?? []).flatMap((a) =>
      second === undefined ? [[a]] : second.filter((b) => !overlaps(a.box, b.box)).map((b) => [a, b]),
    )
    const { key, labels } = kit.legendNames(entries, form === "legend" ? [] : groups, "diagram")
    const plot = { mode: "plot", x: unit, y: unit, padding: flat } as const
    const marks: LayoutFrame = {
      type: "frame",
      name: "Radar marks",
      props: { plot: {}, sizing: { w: "fill", h: "fill" }, layout: plot },
      children: [
        ...rings.map((ring, at) =>
          kit.part(
            "line",
            {
              name: `Grid: ${String(at + 1)}`,
              points: close(ring),
              on: "grid",
            },
            inside,
          ),
        ),
        ...spokes.map(({ name, text, x, y, side, labelX, labelY }) =>
          kit.part("spoke-axis", { name, text, x, y, side, labelX, labelY }),
        ),
        ...tracks.map((track, at) =>
          kit.part(
            "line",
            { ...entries[at]!.props, name: `Profile: ${profileKeys[at]!}`, points: close(track) },
            inside,
          ),
        ),
        ...tracks.flatMap((track, at) =>
          track.flatMap((point, criterion) => {
            if (point === null) return []
            const [x, y] = point
            return [
              kit.part(
                "point",
                {
                  name: `Point: ${profileKeys[at]!} ${keys[criterion]!}`,
                  fill: at === 0 ? "solid" : "ring",
                  tone: at === 0 ? "accent" : "ink",
                },
                { plot: { x, y: 1 - y } },
              ),
            ]
          }),
        ),
      ],
    }
    const dial: LayoutFrame = {
      type: "frame",
      name: "Dial",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{sizing.radar.dial.w}",
          h: "{sizing.radar.dial.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: plot,
      },
      children: [marks, ...labels],
    }
    return chartFrame(
      "Radar",
      "{layout.region.body.w}",
      {
        title,
        subtitle: [subtitle, `common scale 0 to ${String(scaleMax)}`].filter(Boolean).join(", "),
      },
      {
        type: "frame",
        name: "Exhibit",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "center-center" },
        },
        children: [...(key === undefined ? [] : [key]), dial],
      },
      kit,
      missing.join(" "),
    )
  },
})
