export function logoSpecimens(kit, { sampleOf }) {
  const { company, picture, ratio } = sampleOf("logo-wall").logos[0]
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ company, picture, ratio: Number(ratio), emphasis })),
    { hard: "Long text", company: "Civic Rail and Transit Alliance" },
    { hard: "Empty text", company: "Northwind", empty: true },
    { hard: "Number text", company: "360" },
  ]
  return cases.flatMap(({ hard, empty, ...sample }) =>
    ["regular", "large"].map((size) => {
      const props = { ...sample, size }
      return { hard, empty, props, node: kit.part("logo", props) }
    }),
  )
}
