import { type AreaPoint, areaPoints, choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { shades } from "./segment.js"

function runsOf(track: readonly (AreaPoint | null)[]): readonly (readonly AreaPoint[])[] {
  const runs: AreaPoint[][] = [[]]
  for (const point of track) {
    if (point === null) runs.push([])
    else runs.at(-1)!.push(point)
  }
  return runs.filter((run) => run.length > 0)
}

const outlineOf = (run: readonly AreaPoint[]) =>
  [
    ...run.map(([x, top], at) => `${at === 0 ? "M" : "L"}${x} ${top}`),
    ...run.toReversed().map(([x, , bottom]) => `L${x} ${bottom}`),
    "Z",
  ].join(" ")

export const area = definePart({
  name: "area",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Area"),
    points: areaPoints(),
    emphasis,
    shade: choice(["solid", ...shades], "solid"),
    on: choice(["zero", "area"], "zero"),
  },
  variants: emphases,
  settings: {
    lit: "accent1",
    rest: "text",
    shades: {
      darkest: "{part.area.shade.darkest}",
      dark: "{part.area.shade.dark}",
      light: "{part.area.shade.light}",
      lightest: "{part.area.shade.lightest}",
    },
    gap: { weight: "{part.area.gap}", color: "background" },
  },
  build: ({ name, points, emphasis, shade, on }, { lit, rest, shades, gap }) => ({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d: runsOf(points).map(outlineOf).join(" ") },
      fills: [{ kind: "solid", color: { var: emphasis === "emphasised" ? lit : rest } }],
      strokes: on === "area" ? [{ kind: "solid", color: { var: gap.color } }] : [],
      ...(on === "area" ? { stroke: { weight: gap.weight, align: "center", dash: "solid" } } : {}),
      ...(shade === "solid" ? {} : { opacity: shades[shade] }),
    },
  }),
})
