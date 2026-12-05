const widths = [352, 416, 480]

const cases = [
  { low: "Low", high: "High" },
  { emphasis: "emphasised", ramp: "diverging", low: "Below target", middle: "Target", high: "Above target" },
  { emphasis: "muted", low: "Low", high: "High" },
  {
    hard: "Long text",
    ramp: "diverging",
    low: "Below the annual operating target",
    high: "Above the annual operating target",
  },
  { hard: "Empty text", low: "", high: "" },
  { hard: "Number text", low: "0", middle: "1,250", high: "2,500" },
]

export function colorScaleSpecimens(kit) {
  return cases.flatMap(({ hard, ...props }) =>
    widths.map((w, column) => ({
      hard,
      props,
      column,
      empty: hard === "Empty text",
      node: kit.part("color-scale", props, {
        box: { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
      }),
    })),
  )
}
