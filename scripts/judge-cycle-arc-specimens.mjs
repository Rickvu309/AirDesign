import { packageBuild } from "./package-build.mjs"

export async function cycleArcSpecimens(kit, { repo }) {
  const { originBox, rowFrame } = await packageBuild(repo, "@airdesign/taste", "block-tree.js")
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "**+**" })),
    { hard: "Long text", label: "Prompts a review\nof stock on hand" },
    { hard: "Empty text", label: "" },
    { hard: "Number text", label: "+12.8%" },
  ]
  const sizes = [
    { width: 428, nodeWidth: 82, nodeHeight: 52, size: "detail" },
    { width: 480, nodeWidth: 100, nodeHeight: 60, size: "small" },
    { width: 556, nodeWidth: 116, nodeHeight: 72, size: "regular" },
  ]
  const height = 126
  const sizing = { w: "fixed", h: "fixed" }
  return cases.flatMap(({ hard, label, emphasis = "default" }) =>
    sizes.map(({ width, nodeWidth, nodeHeight, size }, column) => {
      const y = (height - nodeHeight) / 2
      const endpoint = (name, x) =>
        kit.part(
          "node",
          { name, text: name, size, inset: "compact", align: "center" },
          { absolute: true, box: { ...originBox(nodeWidth, nodeHeight), x, y }, sizing },
        )
      const props = { emphasis, label }
      const upperArc = kit.part("cycle-arc", {
        ...props,
        name: "Sales to stock",
        from: "Sales",
        to: "Stock",
        direction: "up-right",
        departure: "last-third",
        landing: "first-third",
        ends: "clear",
      })
      if (hard === undefined) upperArc.props.text = { ...upperArc.props.text, style: "body2" }
      if (hard === "Long text") {
        const words = upperArc.props.text
        upperArc.props.text = { ...words, spans: [{ end: words.chars.length, size: 20 }] }
      }
      return {
        hard,
        props,
        column,
        empty: label === "",
        node: rowFrame("Feedback loop", { box: originBox(width, height), sizing }, [
          endpoint("Sales", 0),
          endpoint("Stock", width - nodeWidth),
          upperArc,
          kit.part("cycle-arc", {
            name: "Stock to sales",
            from: "Stock",
            to: "Sales",
            direction: "down-left",
            departure: "first-third",
            landing: "last-third",
            ends: "clear",
            emphasis,
          }),
        ]),
      }
    }),
  )
}
