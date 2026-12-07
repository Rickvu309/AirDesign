import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample, SampleNode } from "./sample.js"

const markSizes = new Set(
  ["size", "radius", "weight", "glyph", "notApplicable.weight"].map((name) => `{part.tick-box.${name}}`),
)
const padding = { t: 0, r: 0, b: 0, l: 0 }
const hug = { w: "hug", h: "hug" } as const

function scaleMark(value: unknown, scale: number, kit: Kit): unknown {
  if (value === "{part.tick-box.lift}") return 0
  if (typeof value === "string" && markSizes.has(value)) return kit.number(value as `{${string}}`) * scale
  if (Array.isArray(value)) return value.map((item) => scaleMark(item, scale, kit))
  if (value === null || typeof value !== "object") return value
  const record = value as { readonly stroke?: { readonly weight: `{${string}}` } }
  if (markSizes.has(record.stroke?.weight ?? "") && kit.number(record.stroke!.weight) === 0) {
    const { radius: _radius, stroke: _stroke, strokes: _strokes, ...painted } = value as Record<string, unknown>
    return scaleMark(painted, scale, kit)
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scaleMark(item, scale, kit)]))
}

export function tickBoxSpecimens(kit: Kit): readonly PartSample[] {
  const states = [
    { state: "to do", text: "To do" },
    { state: "done", text: "Done" },
    { state: "not applicable", text: "Not applicable" },
  ]
  const cases: readonly (Case & { readonly items: readonly { readonly state: string; readonly text: string }[] })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, items: states })),
    { hard: "Long text", items: [{ state: "to do", text: "Confirm staffing for every store before opening week" }] },
    { hard: "Empty text", items: states.map(({ state }) => ({ state, text: "" })) },
    { hard: "Number text", items: [{ state: "done", text: "1,248.75" }] },
  ]
  const scales = [0.8, 1, 1.5]
  const slot = Math.ceil(kit.number("{part.tick-box.size}") * Math.max(...scales))
  return cases.flatMap(({ hard, items, emphasis = "default" }) =>
    scales.map((scale, column) => ({
      hard,
      column,
      props: { emphasis },
      node: {
        type: "frame",
        name: "Tick box examples",
        props: { sizing: hug, layout: { mode: "column", gap: 6, padding, align: "top-left" } },
        children: items.map(({ state, text }) => {
          const mark = scaleMark(kit.part("tick-box", { name: "Mark", state, emphasis }), scale, kit) as SampleNode
          const stacked = items.length > 1
          return {
            type: "frame",
            name: state,
            props: {
              sizing: stacked ? { w: "hug", h: "fixed" } : hug,
              ...(stacked ? { box: { x: 0, y: 0, w: 0, h: slot, rotation: 0, flipH: false, flipV: false } } : {}),
              layout: { mode: "row", gap: 16, padding, align: hard === "Long text" ? "top-left" : "center-left" },
            },
            children: [
              mark,
              kit.part(
                "label",
                { name: "Words", text, size: "small", emphasis },
                {
                  box: { x: 0, y: 0, w: 350, h: 0, rotation: 0, flipH: false, flipV: false },
                  sizing: { w: "fixed", h: "hug" },
                },
              ),
            ],
          }
        }),
      },
    })),
  )
}
