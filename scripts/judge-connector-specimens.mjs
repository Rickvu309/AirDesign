const endpointWidth = 96
const endpointHeight = 48
const fixed = { w: "fixed", h: "fixed" }
const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const offsets = { straight: 0, elbow: 52, curve: 30 }

export function connectorSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Road funding" })),
    { hard: "Long text", label: "Routes traffic\nbefore the launch", route: "elbow", direction: "right-up" },
    { hard: "Empty text", label: "", route: "curve" },
    { hard: "Number text", label: "£1,248.75" },
  ]
  return cases.flatMap(({ hard, label, emphasis = "default", route = "straight", direction = "right" }) =>
    [240, 264, 288].map((span, column) => {
      const props = { from: "Board", to: "Council", label, emphasis, route, direction, head: "triangle" }
      const offset = offsets[route]
      const endpoint = (name, x, y) =>
        kit.part(
          "node",
          { name, text: name, size: "detail", inset: "compact", align: "center" },
          { absolute: true, box: box(x, y, endpointWidth, endpointHeight), sizing: fixed },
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
