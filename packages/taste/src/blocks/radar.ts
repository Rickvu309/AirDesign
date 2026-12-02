import { BlockPropertyError, keysOf, names, type Point, reference, series, text, counts } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import { chartFrame, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 8, rings: 4 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const unit = { kind: "linear", min: 0, max: 1 } as const
const middle = 1 / 2
const keyLine = [
  [0, middle],
  [1, middle],
] satisfies readonly Point[]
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
  advice,
  build: ({ title, subtitle, criteria, profiles, scaleMax }, kit) => {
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

    const key: LayoutFrame = {
      type: "frame",
      name: "Profile key",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "center-center", wrap: true },
      },
      children: profiles.map(([profile], at): LayoutFrame => ({
        type: "frame",
        name: `Key: ${profileKeys[at]!}`,
        props: {
          sizing: { w: "hug", h: "hug" },
          layout: { mode: "row", gap: "{gap.related}", padding: flat, align: "center-left" },
        },
        children: [
          kit.part(
            "line",
            {
              name: "Sample line",
              points: keyLine,
              on: at === 0 ? "page" : "comparison",
              dash: at === 0 ? "solid" : "dash",
            },
            {
              box: {
                x: 0,
                y: 0,
                w: "{sizing.radar.key.w}",
                h: "{sizing.radar.key.h}",
                rotation: 0,
                flipH: false,
                flipV: false,
              },
              sizing: { w: "fixed", h: "fixed" },
            },
          ),
          kit.part("label", { name: "Profile", text: profile, size: "caption", fit: "hug" }),
        ],
      })),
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
        layout: { mode: "plot", x: unit, y: unit, padding: flat },
      },
      children: [
        ...Array.from({ length: rules.rings }, (_, at) =>
          kit.part(
            "line",
            {
              name: `Grid: ${String(at + 1)}`,
              points: close(angles.map((angle) => spot(angle, (at + 1) / rules.rings))),
              on: "grid",
            },
            inside,
          ),
        ),
        ...angles.map((angle, at) => {
          const [x, y] = spot(angle, 1)
          const across = Math.abs(Math.cos(angle)) >= Math.abs(Math.sin(angle)) - Number.EPSILON
          const side = across ? (x < middle ? "left" : "right") : y < middle ? "above" : "below"
          return kit.part("spoke-axis", {
            name: `Criterion: ${keys[at]!}`,
            text: criteria[at]!,
            x,
            y,
            side,
            labelX: across ? (x < middle ? left : right) : x,
            labelY: across ? y : y < middle ? top : bottom,
          })
        }),
        ...profiles.map(([, scores], at) =>
          kit.part(
            "line",
            {
              name: `Profile: ${profileKeys[at]!}`,
              points: close(
                scores.map((score, criterion) => (score === null ? null : spot(angles[criterion]!, score / scaleMax))),
              ),
              on: at === 0 ? "page" : "comparison",
              dash: at === 0 ? "solid" : "dash",
            },
            inside,
          ),
        ),
        ...profiles.flatMap(([, scores], at) =>
          scores.flatMap((score, criterion) => {
            if (score === null) return []
            const [x, y] = spot(angles[criterion]!, score / scaleMax)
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
        children: [key, dial],
      },
      kit,
      missing.join(" "),
    )
  },
})
