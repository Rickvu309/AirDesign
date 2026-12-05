export function mapPinSpecimens(kit) {
  const width = kit.number("{part.map-pin.width}")
  const height = kit.number("{part.map-pin.height}")
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ label: "Leeds", emphasis })),
    { hard: "Long text", label: "Leeds North distribution centre" },
    { hard: "Empty text", label: "" },
    { hard: "Number text", label: "12" },
  ]
  return cases.flatMap(({ hard, ...props }) =>
    [0.75, 1, 1.5].map((scale, column) => {
      const pin = kit.part("map-pin", props)
      const marker = pin.children.at(-1)
      const scaled = {
        ...marker,
        props: {
          ...marker.props,
          box: { ...marker.props.box, w: width * scale, h: height * scale },
        },
      }
      return {
        hard,
        props,
        column,
        empty: props.label === "",
        node: { ...pin, children: [...pin.children.slice(0, -1), scaled] },
      }
    }),
  )
}
