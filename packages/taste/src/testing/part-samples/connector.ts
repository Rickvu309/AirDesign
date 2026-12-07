import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const endpointWidth = 96
const endpointHeight = 48
const fixed = { w: "fixed", h: "fixed" } as const
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const offsets: Readonly<Record<string, number>> = { straight: 0, elbow: 70, curve: 30 }

export function connectorSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly label: string; readonly route?: string; readonly head?: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Road funding" })),
    { hard: "Long text", label: "Routes traffic\nbefore the launch", route: "elbow" },
    { hard: "Empty text", label: "", route: "curve" },
    { hard: "Number text", label: "£1,248.75" },
  ]
  return cases.flatMap(({ hard, label, emphasis = "default", route = "straight", head = "triangle" }) =>
    [240, 264, 288].map((span, column) => {
      const props = { from: "Board", to: "Council", label, emphasis, route, head }
      const offset = offsets[route]!
      const endpoint = (name: string, x: number, y: number) =>
        kit.part(
          "node",
          { name, text: name, size: "detail", inset: "compact", align: "center" },
          { absolute: true as const, box: box(x, y, endpointWidth, endpointHeight), sizing: fixed },
        )
      return {
        hard,
        props,
        column,
        empty: label === "",
        node: {
          type: "frame",
          name: "Connector and endpoints",
          props: { box: box(0, 0, span + 2 * endpointWidth, 2 * offset + endpointHeight), sizing: fixed },
          children: [
            endpoint(props.from, 0, 2 * offset),
            endpoint(props.to, endpointWidth + span, 0),
            kit.part("connector", props),
          ],
        },
      }
    }),
  )
}
