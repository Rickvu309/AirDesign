import { columnFrame, drawBlock, originBox, type Child, type LayoutFrame } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { badge, flat, place, posterSizes, posterText } from "./poster-marks.js"

type Line = { readonly text: string; readonly size: "heading" | "small" }
export type PosterMark = { readonly mark: "frame" | "step" | "route" | "line" | "words"; readonly words: string }

function keyPlaces(kit: Kit, marks: readonly PosterMark[]) {
  const { page, badgeSide, gap, inset, labelInset, iconSide } = posterSizes(kit)
  const swatch = { w: iconSide + badgeSide, h: iconSide }
  const sized = marks.map(({ mark, words }) => {
    const sample = mark === "step" ? badgeSide : mark === "words" ? 0 : swatch.w
    const beside = sample === 0 ? 0 : inset / 2
    const text = Math.ceil(kit.labelSize(words, "caption").w) + labelInset
    return { mark, words, sample, beside, text, width: sample + beside + text }
  })
  const flow = (limit: number) => {
    let x = 0
    let row = 0
    const places = sized.map((each) => {
      if (x > 0 && x + each.width > limit) {
        x = 0
        row += 1
      }
      const left = x
      x += each.width + gap
      return { ...each, left, top: row * (badgeSide + inset) }
    })
    return { places, rows: row + 1 }
  }
  const natural = flow(page.w)
  const total = sized.reduce((sum, { width }) => sum + width + gap, 0)
  let limit = Math.max(Math.ceil(total / natural.rows), ...sized.map(({ width }) => width))
  let laid = natural.rows === 1 ? natural : flow(limit)
  while (laid.rows > natural.rows && limit < page.w) {
    limit += inset
    laid = flow(limit)
  }
  return { places: laid.places, swatch, height: laid.rows * badgeSide + (laid.rows - 1) * inset }
}

function keyRow(kit: Kit, marks: readonly PosterMark[]): LayoutFrame {
  const { page, badgeSide, badgeColors } = posterSizes(kit)
  const { places, swatch, height } = keyPlaces(kit, marks)
  const stroke = { weight: "{stroke.hairline}", dash: "dash", align: "inside" } as const
  const children = places.flatMap(({ mark, words, sample, beside, text, left, top }, index): readonly Child[] => [
    ...(mark === "step"
      ? [badge(`Key mark ${String(index + 1)}`, 1, { x: left, y: top, w: badgeSide, h: badgeSide }, badgeColors)]
      : mark === "frame"
        ? [
            drawBlock({
              type: "shape",
              name: `Key mark ${String(index + 1)}`,
              props: {
                ...place({ x: left, y: top + (badgeSide - swatch.h) / 2, ...swatch }),
                geometry: { kind: "rect" },
                strokes: [{ kind: "solid", color: { var: "text2" } }],
                stroke,
              },
            }),
          ]
        : mark === "route" || mark === "line"
          ? [
              drawBlock({
                type: "shape",
                name: `Key mark ${String(index + 1)}`,
                props: {
                  ...place({ x: left, y: top + badgeSide / 2, w: swatch.w, h: 0 }),
                  geometry: { kind: "path", d: "M0 0 H1" },
                  strokes: [{ kind: "solid", color: { var: mark === "route" ? "accent1" : "text2" } }],
                  stroke: {
                    weight: mark === "route" ? "{stroke.heavy}" : "{stroke.regular}",
                    align: "center",
                    dash: "solid",
                  },
                },
              }),
            ]
          : []),
    posterText(`Key words ${String(index + 1)}`, words, {
      x: left + sample + beside,
      y: top,
      w: text,
      h: badgeSide,
    }),
  ])
  return {
    type: "frame",
    name: "Key",
    props: { ...place({ x: 0, y: 0, w: page.w, h: height }), layout: { mode: "none" } },
    children,
  }
}

export function sharedTransport(links: readonly { readonly over: string }[]): string | undefined {
  const counts = new Map<string, number>()
  for (const { over } of links) counts.set(over.trim(), (counts.get(over.trim()) ?? 0) + 1)
  const [first, second] = [...counts].toSorted((one, two) => two[1] - one[1])
  return first !== undefined && first[1] > 1 && (second === undefined || second[1] < first[1]) ? first[0] : undefined
}

export function zonePosterPage(
  kit: Kit,
  name: string,
  lines: readonly Line[],
  given: readonly PosterMark[],
  refuse: (field: string, note: string) => never,
  drawing: (room: Kit) => Child,
  width?: number,
  numbers: Readonly<Record<string, number>> = {},
): LayoutFrame {
  const { page, gap } = posterSizes(kit)
  if (kit.number("{layout.slide.w}") < page.w)
    refuse("size", "the poster needs a wide slide (16:9). Switch the deck to wide, or use size slide and split it")
  const shown = lines.filter(({ text }) => text.trim() !== "")
  const marks = flat(kit) ? given.filter(({ mark }) => mark === "words") : given
  const taken =
    shown.reduce(
      (sum, { text, size }) =>
        sum + Math.ceil(kit.labelSize(text, size === "heading" ? "heading" : "label", page.w).h) + gap,
      0,
    ) + (marks.length === 0 ? 0 : keyPlaces(kit, marks).height + gap)
  const room: Kit = {
    ...kit,
    number: (reference) =>
      reference === "{sizing.zonePoster.h}"
        ? page.h - taken
        : reference === "{sizing.zonePoster.w}" && width !== undefined
          ? Math.min(page.w, width)
          : (numbers[reference] ?? kit.number(reference)),
  }
  return columnFrame(
    name,
    {
      box: originBox(page.w, page.h),
      sizing: { w: "fixed", h: "fixed", minW: page.w, minH: page.h },
      gap,
      align: "top-center",
    },
    [
      ...shown.map(({ text, size }) =>
        kit.part(
          "label",
          { name: size === "heading" ? "Finding" : "Route policy", text, size, align: "center" },
          { box: originBox(page.w, 0), sizing: { w: "fixed", h: "hug" } },
        ),
      ),
      drawing(room),
      ...(marks.length === 0 ? [] : [keyRow(kit, marks)]),
    ],
  )
}
