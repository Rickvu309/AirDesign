import explainValues from "../packages/taste/files/variables/by-need/explain.json" with { type: "json" }
import showValues from "../packages/taste/files/variables/by-need/show.json" with { type: "json" }

const columns = [
  { w: 360, density: "compact", item: "detail" },
  { w: 440, density: "regular", item: "small" },
  { w: 600, density: "regular", item: "small" },
]
const flat = { t: 0, r: 0, b: 0, l: 0 }
const gap = (density) => (density === "regular" ? "{part.panel.gap}" : "{part.panel.gap.compact}")
const items = ["Open accounts", "Pay suppliers"]
const cases = [
  { title: "Run accounts" },
  { emphasis: "emphasised", title: "Run accounts" },
  { emphasis: "muted", title: "Run accounts" },
  { hard: "Long text", title: "Revenue grew across all regions in the second half" },
  { hard: "Empty text", title: "" },
  { hard: "Number text", title: "1,248.75" },
]

export function panelSpecimens(kit) {
  return cases.flatMap(({ hard, emphasis = "default", title }) =>
    columns.map(({ w, density, item }, column) => {
      const props = { name: "Panel", title, density, emphasis }
      const node = kit.part("panel", props, {
        box: { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        children: [
          {
            type: "frame",
            name: "Items",
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "row", gap: gap(density), padding: flat, align: "top-left" },
            },
            children: items.map((text, at) =>
              kit.part(
                "node",
                { name: `Item ${at + 1}`, text, tone: "plain", size: item, inset: "compact", weight: "regular" },
                { sizing: { w: "fill", h: "hug" } },
              ),
            ),
          },
        ],
      })
      return { hard, props, node, column, empty: title === "" }
    }),
  )
}

const panelSpecimenWidths = {
  "{layout.region.apiExample.w}": showValues.base["layout.region.apiExample.w"],
  "{layout.region.codeBlock.w}": showValues.base["layout.region.codeBlock.w"],
  "{layout.region.participantFlow.w}": explainValues.base["layout.region.participantFlow.w"],
}

export function panelSpecimenAtBaseWidth(block, root, partNamesOf) {
  const width = panelSpecimenWidths[root.props.box.w]
  if (width === undefined) return root

  const specimen = (node) => {
    const names = partNamesOf(node)
    if (block === "code-block" && names.includes("panel")) {
      const inset = "{part.panel.inset}"
      const layout = { ...node.props.layout, padding: { t: inset, r: inset, b: inset, l: inset } }
      return { ...node, props: { ...node.props, layout } }
    }
    if (block === "api-example" && names.includes("code-snippet")) {
      const children = node.children.map((row) =>
        row.props.layout.gap === "{gap.group}"
          ? { ...row, props: { ...row.props, layout: { ...row.props.layout, gap: "{part.code-snippet.gap}" } } }
          : row,
      )
      return { ...node, children }
    }
    if (!node.children) return node
    const children = node.children.map(specimen)
    if (block === "participant-flow" && node.name === "Trial flow") {
      const layout = { ...node.props.layout, gap: "{space.150}", padding: { ...node.props.layout.padding, t: 0 } }
      return { ...node, props: { ...node.props, layout }, children }
    }
    return children.some((child, index) => child !== node.children[index]) ? { ...node, children } : node
  }
  return { ...specimen(root), props: { ...root.props, box: { ...root.props.box, w: width } } }
}
