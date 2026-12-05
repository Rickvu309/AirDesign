export function quoteSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ words: "We ship in two days.", emphasis })),
    { hard: "Long text", words: "We cut the month-end close from nine days to four." },
    { hard: "Empty text", words: "We close in four days.", person: "", role: "Finance Director" },
    { hard: "Number text", words: "1,248.75" },
  ]
  return cases.flatMap(({ hard, person = "Maya Chen", role = "", ...sample }) =>
    ["small", "regular", "large"].map((size) => {
      const props = { ...sample, person, role, size }
      return { hard, props, node: kit.part("quote", props), empty: props.person === "" }
    }),
  )
}
