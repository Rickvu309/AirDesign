export function quoteSpecimens(kit) {
  const bodyLineHeight = kit.labelSize("Quote", "body").h
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ words: "We ship in two days.", emphasis })),
    { hard: "Long text", words: "We cut the month-end close from nine days to four." },
    { hard: "Empty text", words: "We close in four days.", person: "", role: "Finance Director" },
    { hard: "Number text", words: "1,248.75" },
  ]
  return cases.flatMap(({ hard, person = "Maya Chen", role = "", ...sample }) =>
    ["small", "regular", "large"].map((size) => {
      const props = { ...sample, person, role, size }
      const quote = kit.part("quote", props)
      const [words, byline] = quote.children
      const minH = Math.ceil(bodyLineHeight * (hard === "Long text" ? 2 : 1))
      const alignedWords = { ...words, props: { ...words.props, sizing: { ...words.props.sizing, minH } } }
      const node = { ...quote, children: [alignedWords, byline] }
      return { hard, props, node, empty: props.person === "" }
    }),
  )
}
