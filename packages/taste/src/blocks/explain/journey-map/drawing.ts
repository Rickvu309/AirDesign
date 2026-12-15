import type { Kit } from "../../../parts/index.js"
import { type Child, type Point, drawBlock, gridFrame, noPadding, originBox, rowFrame } from "../../../tree/index.js"

export function emotionPath(track: readonly (Point | null)[]) {
  return track
    .map((point, at) => {
      if (!point) return ""
      const [x, y] = point
      const previous = track[at - 1]
      if (!previous) return `M${x} ${y}`
      const middle = (x + previous[0]) / 2
      return `C${middle} ${previous[1]} ${middle} ${y} ${x} ${y}`
    })
    .join(" ")
}

export function journeyRows(
  kit: Kit,
  lows: readonly boolean[],
  {
    compact,
    roomy,
    hasFeelings,
    divider,
  }: { compact: boolean; roomy: boolean; hasFeelings: boolean; divider: `{${string}}` },
) {
  const columns = [
    { fr: compact ? "{layout.region.journeyMap.laneShare}" : "{layout.region.journeyMap.wideLaneShare}" },
    ...lows.map(() => ({ fr: "{layout.region.journeyMap.phaseShare}" }) as const),
  ] as const
  const inset = roomy && !compact ? "{space.200}" : "{space.050}"
  const pad = roomy ? "{space.150}" : "{space.025}"
  const row = (name: string, children: readonly Child[], tall = false) =>
    gridFrame(
      name,
      {
        columns,
        rows: tall ? [{ fr: 1 }] : ["hug"],
        sizing: { w: "fill", h: tall ? "fill" : "hug" },
      },
      children,
    )
  const lane = (name: string) =>
    kit.part(
      "label",
      { name, text: name, size: "caption", weight: "bold", emphasis: "muted", alignV: "center" },
      { cell: { row: 0, col: 0 }, sizing: { w: "fill", h: "fill" } },
    )
  const cell = (
    name: string,
    col: number,
    children: readonly Child[],
    role: "header" | "body" | "reason" | "footer" = "body",
  ): Child => {
    const header = role === "header"
    const vertical = roomy ? (header ? "{space.250}" : "{space.200}") : pad
    const rule = header || role === "footer"
    return drawBlock({
      type: "frame",
      name,
      props: {
        cell: { row: 0, col: col + 1 },
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "column",
          gap: pad,
          align: header
            ? "center-center"
            : role === "reason"
              ? "bottom-center"
              : !hasFeelings && role === "body"
                ? "center-left"
                : "top-left",
          padding: { t: vertical, b: vertical, l: inset, r: inset },
        },
        fills: lows[col] ? [{ kind: "solid", color: "{color.surface.raised}" }] : [],
        ...(rule
          ? {
              strokes: [{ kind: "solid", color: header ? "{color.text.default}" : divider }],
              stroke: {
                weight: "{stroke.thin}",
                align: "inside",
                dash: "solid",
                sides: header ? { b: "{stroke.thin}" } : { t: "{stroke.thin}" },
              },
            }
          : {}),
      },
      children,
    })
  }
  const step = (key: string, number: number, action: Child, focus: boolean) => {
    const side = kit.number(roomy ? "{size.48}" : "{size.40}")
    const index = drawBlock({
      type: "frame",
      name: `Number: ${key} ${String(number)}`,
      props: {
        box: originBox(side, side),
        sizing: { w: "fixed", h: "fixed" },
        radius: "{radius.full}",
        layout: { mode: "column", gap: 0, align: "center-center", padding: noPadding },
        fills: [{ kind: "solid", color: focus ? "{color.surface.default}" : "{color.surface.raised}" }],
      },
      children: [
        kit.part("label", {
          name: `Step number ${String(number)}`,
          text: String(number),
          size: "caption",
          align: "center",
        }),
      ],
    })
    return rowFrame(
      `Numbered step: ${key} ${String(number)}`,
      { sizing: { w: "fill", h: "hug" }, gap: "{space.100}", align: "center-left" },
      [index, action],
    )
  }
  return { row, cell, lane, step }
}
