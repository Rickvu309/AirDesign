export function keyValueSpecimens(kit) {
  const samples = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({
      emphasis,
      key: "Operating margin",
      value: "18.4%",
    })),
    {
      hard: "Long text",
      key: "Operating footprint",
      value: "Northern Europe and the Mediterranean",
    },
    {
      hard: "Empty text",
      key: "shipped_at",
      value: "",
      treatment: "identifier",
    },
    {
      hard: "Number text",
      key: "Annual revenue per site",
      value: "€1,248.75",
    },
  ]
  return samples.map(({ hard, ...props }) => ({
    hard,
    props,
    node: kit.part("key-value", props),
    empty: props.value === "",
  }))
}
