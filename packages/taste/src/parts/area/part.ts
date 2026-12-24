import { type AreaPoint, areaPoints, choice, emphasis, emphases, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { fillSettings, rampFills } from "../../tree/index.js"
import { pathWithinLimit } from "../line-path.js"
import { shades } from "../shades.js"

function runsOf(track: readonly (AreaPoint | null)[]): readonly (readonly AreaPoint[])[] {
  const runs: AreaPoint[][] = [[]]
  for (const point of track) {
    if (point === null) runs.push([])
    else runs.at(-1)!.push(point)
  }
  return runs.filter((run) => run.length > 0)
}

const outlineOf = (run: readonly AreaPoint[], at: (value: number) => number) =>
  [
    ...run.map(([x, top], i) => `${i === 0 ? "M" : "L"}${at(x)} ${at(top)}`),
    ...run.toReversed().map(([x, , bottom]) => `L${at(x)} ${at(bottom)}`),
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
    ramp: choice(["none", ...rampFills], "none"),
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
    ramps: fillSettings("area"),
    gap: { weight: "{part.area.gap}", color: "background" },
  },
  build: ({ name, points, emphasis, shade, ramp, on }, { lit, rest, shades, ramps, gap }) => {
    const color = ramp === "none" ? { var: emphasis === "emphasised" ? lit : rest } : ramps[ramp]
    const opacity = ramp === "none" && shade !== "solid" ? shades[shade] : undefined
    const stacked = on === "area"
    const surface = { var: gap.color }
    const outlines = pathWithinLimit((at) =>
      runsOf(points)
        .map((run) => outlineOf(run, at))
        .join(" "),
    )
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "path", d: outlines },
        fills:
          stacked && opacity !== undefined
            ? [
                { kind: "solid", color: surface },
                { kind: "solid", color, opacity },
              ]
            : [{ kind: "solid", color }],
        strokes: stacked ? [{ kind: "solid", color: surface }] : [],
        ...(stacked ? { stroke: { weight: gap.weight, align: "center", dash: "solid" } } : {}),
        ...(!stacked && opacity !== undefined ? { opacity } : {}),
      },
    }
  },
})
