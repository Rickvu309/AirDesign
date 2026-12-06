import { beside } from "../parts/beside.js"
import { textBeside } from "../parts/text-layer.js"
import { measureWith, textFromMarkdown } from "@airdesign/doom"

import {
  BlockPropertyError,
  filled,
  keysOf,
  names,
  type Point,
  reference,
  series,
  text,
  counts,
} from "../block-props.js"
import { drawBlock, type LayoutFrame, columnFrame, noPadding, originBox } from "../block-tree.js"
import type { LegendAnchor } from "../parts/legend.js"
import { styles } from "../styles.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 8, rings: 4 })
const unit = { kind: "linear", min: 0, max: 1 } as const
const middle = 1 / 2
const measureLabel = measureWith({})
const labelThemes = styles.flatMap(({ theme, variants }) => [theme, ...variants.map(({ theme }) => theme)])
const keyLine = [
  [0, middle],
  [1, middle],
] satisfies readonly Point[]
type Side = "left" | "right" | "above" | "below"
const criterionLine = filled("", "the criterion named at the end of the spoke")
const anchor = { sizing: { w: "fixed", h: "fixed" } } as const
const layerNamed = (name: string) => name as never
const plotBox = {
  sizing: { w: "fill", h: "fill" },
  layout: { mode: "plot", x: unit, y: unit, padding: noPadding },
} as const

function spokeAxis({
  name,
  text,
  x,
  y,
  labelX,
  labelY,
  side,
}: {
  name: string
  text: string
  x: number
  y: number
  labelX: number
  labelY: number
  side: Side
}) {
  if (!criterionLine.accepts(text))
    throw new BlockPropertyError("text", `spoke-axis: text must be ${criterionLine.type}`)
  const place = beside(side, "{part.spoke-axis.gap}")
  const label = textBeside(
    { name: `${name} label`, text, emphasis: "default" },
    { style: "caption" },
    { ...place, hug: true },
  )
  const start = `${name} centre`
  const end = `${name} end`
  return drawBlock({
    type: "frame",
    name,
    props: plotBox,
    children: [
      {
        type: "frame",
        name: `${name} guide`,
        props: plotBox,
        children: [
          { type: "frame", name: start, props: { ...anchor, plot: { x: middle, y: middle } } },
          { type: "frame", name: end, props: { ...anchor, plot: { x, y: 1 - y } } },
          {
            type: "shape",
            name: `${name} line`,
            props: {
              geometry: {
                kind: "line",
                start: { node: layerNamed(start), site: "c" },
                end: { node: layerNamed(end), site: "c" },
                route: "straight",
                arrows: ["none", "none"],
              },
              fills: [],
              strokes: [{ kind: "solid", color: { var: "text2" } }],
              stroke: { weight: "{part.spoke-axis.weight}", align: "center", dash: "solid" },
            },
          },
        ],
      },
      {
        type: "frame",
        name: `${name} caption`,
        props: plotBox,
        children: [{ ...label, props: { ...label.props, plot: { ...place.plot, x: labelX, y: 1 - labelY } } }],
      },
    ],
  })
}

type LabelBox = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type ProfileAnchor = LegendAnchor & { readonly box: LabelBox }
type Segment = readonly [Point, Point]

function labelSize(words: string) {
  const text = textFromMarkdown(words, "caption")
  const sizes = labelThemes.map((theme) => measureLabel(text, theme, null))
  return { w: Math.max(...sizes.map(({ w }) => w)), h: Math.max(...sizes.map(({ h }) => h)) }
}

function labelBox(x: number, y: number, w: number, h: number, side: Side, gap: number): LabelBox {
  return {
    x: side === "left" ? x - w - gap : side === "right" ? x + gap : x - w / 2,
    y: side === "above" ? y - h - gap : side === "below" ? y + gap : y - h / 2,
    w,
    h,
  }
}

const distanceBetween = (a: LabelBox, b: LabelBox) =>
  Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h))
const distanceToBox = (box: LabelBox, [x, y]: Point) => distanceBetween(box, { x, y, w: 0, h: 0 })

function crossesLabel([a, b]: Segment, box: LabelBox): boolean {
  const first = Math.max(box.y, Math.min(a[1], b[1]))
  const last = Math.min(box.y + box.h, Math.max(a[1], b[1]))
  if (first > last) return false
  const xAt = (y: number) => a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])
  const [from, to] = a[1] === b[1] ? [a[0], b[0]] : [xAt(first), xAt(last)]
  return Math.min(from, to) <= box.x + box.w && Math.max(from, to) >= box.x
}

const between = ([a, b]: Segment, share: number): Point => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]
const delta = ([ax, ay]: Point, [bx, by]: Point): Point => [bx - ax, by - ay]
const dot = ([ax, ay]: Point, [bx, by]: Point) => ax * bx + ay * by

function lineClearance(segment: Segment, box: LabelBox): number {
  if (crossesLabel(segment, box)) return 0
  const [a, b] = segment
  const along = delta(a, b)
  const lengthSquared = dot(along, along)
  const corners = [box.x, box.x + box.w].flatMap((x) =>
    [box.y, box.y + box.h].map((y) => {
      const share = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, dot(delta(a, [x, y]), along) / lengthSquared))
      const [px, py] = between(segment, share)
      return Math.hypot(px - x, py - y)
    }),
  )
  return Math.min(distanceToBox(box, a), distanceToBox(box, b), ...corners)
}

function awayFrom(segment: Segment, at: Point, other: Point): Point | undefined {
  const [dx, dy] = delta(...segment)
  const length = Math.hypot(dx, dy)
  if (length === 0) return undefined
  const normal: Point = [dy / length, -dx / length]
  const side = dot(normal, delta(other, at))
  if (side === 0) return undefined
  return side > 0 ? normal : [-normal[0], -normal[1]]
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
    const unscored = profiles.find(([, scores]) => scores.every((score) => score === null))
    if (unscored !== undefined)
      throw new BlockPropertyError(
        "profiles",
        `radar: give ${JSON.stringify(unscored[0])} a score for at least one criterion, or leave it out`,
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
    const spokeLabelClearance = kit.number("{sizing.radar.spokeLabelClearance}")
    const segmentDivisions = kit.number("{sizing.radar.segmentDivisions}")
    const spokeGap = kit.number("{part.spoke-axis.gap}")
    const strokeRadius = kit.number("{part.line.weight.default}") / 2
    const pointRadius = kit.number("{part.point.size}") / 2
    const spokes = angles.map((angle, at) => {
      const [x, y] = spot(angle, 1)
      const across = Math.abs(Math.cos(angle)) >= Math.abs(Math.sin(angle)) - Number.EPSILON
      const side: Side = across ? (x < middle ? "left" : "right") : y < middle ? "above" : "below"
      const labelX = across ? (x < middle ? left : right) : x
      const labelY = across ? y : y < middle ? top : bottom
      const text = criteria[at]!
      const { w, h } = labelSize(text)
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
      label: `Series: ${profileKeys[at]!}`,
      props: { points: keyLine, on: at === 0 ? "page" : "comparison", dash: at === 0 ? "solid" : "dash" },
    }))
    const tracks = profiles.map(([, scores]) =>
      scores.map((score, at) => (score === null ? null : spot(angles[at]!, score / scaleMax))),
    )
    const rings = Array.from({ length: rules.rings }, (_, at) =>
      angles.map((angle) => spot(angle, (at + 1) / rules.rings)),
    )
    const pixels = ([x, y]: Point): Point => [x * dialWidth, y * dialHeight]
    const profilePoints = tracks.map((track) => track.filter((point) => point !== null).map(pixels))
    const edges = tracks.map((track) =>
      track.map((a, at): Segment | undefined => {
        const b = track[(at + 1) % track.length]
        return a === null || b == null ? undefined : [pixels(a), pixels(b)]
      }),
    )
    const profileNames = profiles.map(([words]) => {
      const text = `**${words}**`
      return { text, ...labelSize(text) }
    })
    const anchor = (at: number, point: Point, [dx, dy]: Point): ProfileAnchor | undefined => {
      const { text, w, h } = profileNames[at]!
      const offset = (Math.abs(dx) * w + Math.abs(dy) * h) / 2 + labelGap
      const x = point[0] + dx * offset
      const y = point[1] + dy * offset
      const box = { x: x - w / 2, y: y - h / 2, w, h }
      const roomWidth = 2 * Math.min(x, dialWidth - x)
      const roomHeight = 2 * Math.min(y, dialHeight - y)
      if (
        w + 2 * labelGap > roomWidth ||
        h + labelGap > roomHeight ||
        spokes.some((item) => distanceBetween(box, item.box) < spokeLabelClearance * Math.max(h, item.box.h)) ||
        profilePoints.some((points) => points.some((point) => distanceToBox(box, point) < pointRadius)) ||
        edges.some((line, i) =>
          line.some((edge) => edge !== undefined && lineClearance(edge, box) < strokeRadius + (i === at ? 0 : h)),
        )
      )
        return undefined
      return {
        box,
        place: { plot: { x: x / dialWidth, y: 1 - y / dialHeight } },
        text,
        backdrop: "page",
        ...(at === 0 ? { emphasis: "emphasised" } : {}),
        w: roomWidth,
        h: roomHeight,
      }
    }
    const groups = (): readonly (readonly ProfileAnchor[])[] => {
      const [first, second] = edges
      if (first === undefined) return []
      if (second === undefined) {
        const centre = pixels([middle, middle])
        const points = (profilePoints[0] ?? []).toSorted(
          (a, b) => Math.hypot(...delta(centre, b)) - Math.hypot(...delta(centre, a)),
        )
        const directions: readonly Point[] = [
          [1, 0],
          [-1, 0],
          [0, -1],
          [0, 1],
        ]
        const pointLabels = points.flatMap((point) =>
          directions.flatMap((direction) => {
            const label = anchor(0, point, direction)
            return label === undefined ? [] : [[label]]
          }),
        )
        if (pointLabels.length > 0) return pointLabels
        return first.flatMap((edge) => {
          if (edge === undefined) return []
          const point = between(edge, middle)
          const outward = awayFrom(edge, point, centre)
          if (outward === undefined) return []
          const label = anchor(0, point, outward) ?? anchor(0, point, [-outward[0], -outward[1]])
          return label === undefined ? [] : [[label]]
        })
      }
      const pairs = first.flatMap((a, at) => {
        const b = second[at]
        return a === undefined || b === undefined
          ? []
          : [{ a, b, gap: Math.hypot(...delta(between(a, middle), between(b, middle))) }]
      })
      return pairs
        .sort((a, b) => b.gap - a.gap)
        .flatMap(({ a, b }) =>
          [middle, 1 / segmentDivisions, 2 / segmentDivisions].flatMap((share) => {
            const firstPoint = between(a, share)
            const secondPoint = between(b, share)
            const firstSide = awayFrom(a, firstPoint, secondPoint)
            const secondSide = awayFrom(b, secondPoint, firstPoint)
            if (firstSide === undefined || secondSide === undefined) return []
            const firstLabel = anchor(0, firstPoint, firstSide)
            const secondLabel = anchor(1, secondPoint, secondSide)
            return firstLabel !== undefined &&
              secondLabel !== undefined &&
              distanceBetween(firstLabel.box, secondLabel.box) >= labelGap
              ? [[firstLabel, secondLabel]]
              : []
          }),
        )
    }
    const named = form === "legend" ? [] : groups()
    const { key, labels, group } = kit.legendNames(entries, named, "diagram")
    const taken = [...spokes.map(({ box }) => box), ...(group === undefined ? [] : named[group]!.map(({ box }) => box))]
    const step = (2 * Math.PI) / criteria.length
    const ringValues = rings.map((_, at) => String(Number(((scaleMax * (at + 1)) / rules.rings).toFixed(1))))
    const ringLabelsAt = (angle: number, turn: number) =>
      ringValues.map((text, at) => {
        const reach = (((at + 1) / rules.rings) * Math.cos(step / 2)) / Math.cos(step * (turn - middle))
        const [x, y] = spot(angle + step * turn, reach)
        const { w, h } = labelSize(text)
        const box = { x: x * dialWidth - w / 2, y: y * dialHeight - h / 2, w, h }
        const clear =
          profilePoints.every((points) => points.every((point) => distanceToBox(box, point) >= pointRadius)) &&
          edges.every((line) => line.every((edge) => edge === undefined || lineClearance(edge, box) >= strokeRadius)) &&
          taken.every((other) => distanceBetween(box, other) >= labelGap) &&
          spokes.every(({ x, y }) => lineClearance([pixels([middle, middle]), pixels([x, y])], box) >= spokeGap)
        return { text, x, y, box, clear }
      })
    const turns = Array.from({ length: segmentDivisions * 2 - 1 }, (_, at) => (at + 1) / (segmentDivisions * 2))
    const spots = angles
      .flatMap((angle) =>
        turns.map((turn) => ({ placed: ringLabelsAt(angle, turn), angle: angle + step * turn, turn })),
      )
      .toSorted(
        (a, b) => Math.sin(a.angle) - Math.sin(b.angle) || Math.abs(a.turn - middle) - Math.abs(b.turn - middle),
      )
    const apart = (placed: readonly { readonly box: LabelBox }[]) =>
      placed.every(({ box }, at) => placed.slice(at + 1).every((other) => distanceBetween(box, other.box) > 0))
    const ringLabels =
      [() => true, (at: number) => (at + 1) % 2 === 0]
        .map((shown) =>
          spots
            .map(({ placed }) => placed.filter((_, at) => shown(at)))
            .find((placed) => placed.every(({ clear }) => clear) && apart(placed)),
        )
        .find((placed) => placed !== undefined) ?? []
    const plot = { mode: "plot", x: unit, y: unit, padding: noPadding } as const
    const marks: LayoutFrame = {
      type: "frame",
      name: "Radar marks",
      props: { plot: {}, sizing: { w: "fill", h: "fill" }, layout: plot },
      children: [
        ...rings.map((ring, at) =>
          kit.part("gridline", { name: `Grid: ${String(at + 1)}`, points: close(ring) }, inside),
        ),
        ...spokes.map(spokeAxis),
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
        box: originBox("{sizing.radar.dial.w}", "{sizing.radar.dial.h}"),
        sizing: { w: "fixed", h: "fixed" },
        layout: plot,
      },
      children: [
        marks,
        ...ringLabels.map(({ text, x, y }) =>
          kit.part(
            "label",
            {
              name: `Scale: ${text}`,
              text,
              size: "caption",
              emphasis: "muted",
              side: "inside",
              fit: "hug",
              backdrop: "page",
            },
            { plot: { x, y: 1 - y } },
          ),
        ),
        ...labels,
      ],
    }
    return chartFrame(
      "Radar",
      "{layout.region.body.w}",
      {
        title,
        subtitle: [subtitle, `common scale 0 to ${String(scaleMax)}`].filter(Boolean).join(", "),
      },
      columnFrame("Exhibit", { sizing: { w: "fill", h: "fill" }, gap: "{gap.related}", align: "center-center" }, [
        ...(key === undefined ? [] : [key]),
        dial,
      ]),
      kit,
      missing.join(" "),
    )
  },
})
