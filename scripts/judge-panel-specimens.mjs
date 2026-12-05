import explainValues from "../packages/taste/files/variables/by-need/explain.json" with { type: "json" }
import showValues from "../packages/taste/files/variables/by-need/show.json" with { type: "json" }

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
