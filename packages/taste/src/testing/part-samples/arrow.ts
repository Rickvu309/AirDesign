import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const endpointWidth = 96
const endpointHeight = 48
const fixed = { w: "fixed", h: "fixed" } as const
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

const arrowSpans = [256, 300, 352]

export function arrowSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly label: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Routes to" })),
    { hard: "Long text", label: "Reads and writes\norders [SQL]" },
    { hard: "Empty text", label: "" },
    { hard: "Number text", label: "1,248.75" },
  ]
  return cases.flatMap(({ hard, label, emphasis = "default" }) =>
    arrowSpans.map((span, column) => {
      const props = { from: "Source", to: "Target", label, emphasis, route: "straight" }
      const endpoint = (name: string, x: number) =>
        kit.part(
          "node",
          { name, text: name, size: "detail", inset: "compact", align: "center" },
          { absolute: true as const, box: box(x, 0, endpointWidth, endpointHeight), sizing: fixed },
        )
      return {
        hard,
        props,
        column,
        empty: label === "",
        node: {
          type: "frame",
          name: "Arrow and endpoints",
          props: { box: box(0, 0, span + 2 * endpointWidth, endpointHeight), sizing: fixed },
          children: [endpoint(props.from, 0), endpoint(props.to, endpointWidth + span), kit.part("arrow", props)],
        },
      }
    }),
  )
}
