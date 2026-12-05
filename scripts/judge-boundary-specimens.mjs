const cases = [
  { name: "Private network" },
  { name: "Private network", emphasis: "emphasised" },
  { name: "Private network", emphasis: "muted" },
  { name: "Regional payments hub", hard: "Long text" },
  { name: "", hard: "Empty text" },
  { name: "10.32.0.0/16", hard: "Number text" },
]

const widths = [300, 368, 456]
const sizing = { w: "fixed", h: "hug" }
const box = (w) => ({ x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false })

export function boundarySpecimens(kit) {
  const inset = kit.number("{part.boundary.zone.inset}")
  const gap = kit.number("{gap.related}")
  return cases.flatMap(({ name, hard, emphasis = "default" }) =>
    widths.map((width, column) => {
      const inside = width - 2 * inset
      const props = { name, emphasis, outline: "zone" }
      const children = ["Gateway", "Store"].map((text) =>
        kit.part(
          "node",
          { name: text, text, size: "detail", align: "center" },
          { box: box((inside - gap) / 2), sizing },
        ),
      )
      const group = {
        type: "frame",
        name: "Services",
        props: {
          box: box(inside),
          sizing,
          layout: { mode: "row", align: "center-left", gap, padding: { t: 0, r: 0, b: 0, l: 0 } },
        },
        children,
      }
      const node = kit.part("boundary", props, { box: box(width), sizing, children: [group] })
      return { hard, props, column, node, empty: name === "" }
    }),
  )
}
