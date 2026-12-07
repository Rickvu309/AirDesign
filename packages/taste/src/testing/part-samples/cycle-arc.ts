import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function cycleArcSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly label: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "**+**" })),
    { hard: "Long text", label: "Prompts a review\nof stock on hand" },
    { hard: "Empty text", label: "" },
    { hard: "Number text", label: "+12.8%" },
  ]
  const sizes = [
    { width: 440, nodeWidth: 82 },
    { width: 480, nodeWidth: 100 },
    { width: 556, nodeWidth: 116 },
  ]
  const height = 126
  const nodeHeight = 36
  const at = (x: number, y: number, w: number, h: number) => ({
    absolute: true as const,
    box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: "fixed" } as const,
  })
  return cases.flatMap(({ hard, label: caption, emphasis = "default" }) =>
    sizes.map(({ width, nodeWidth }, column) => {
      const endpoint = (name: string, x: number) =>
        kit.part(
          "node",
          { name, text: name, size: "detail", inset: "compact", align: "center" },
          at(x, (height - nodeHeight) / 2, nodeWidth, nodeHeight),
        )
      const label = column === 2 ? caption.replace("\n", " ") : caption
      const props = { emphasis, label }
      const upperArc = kit.part("cycle-arc", {
        ...props,
        name: "Sales to stock",
        from: "Sales",
        to: "Stock",
        direction: "up-up",
      })
      if (hard === undefined) {
        const props = upperArc.props as { text: object }
        props.text = { ...props.text, style: "body2" }
      }
      return {
        hard,
        props,
        column,
        empty: label === "",
        node: {
          type: "frame",
          name: "Feedback loop",
          props: { ...at(0, 0, width, height), absolute: false },
          children: [
            endpoint("Sales", 0),
            endpoint("Stock", width - nodeWidth),
            upperArc,
            kit.part("cycle-arc", {
              name: "Stock to sales",
              from: "Stock",
              to: "Sales",
              direction: "down-down",
              emphasis,
            }),
          ],
        },
      }
    }),
  )
}
