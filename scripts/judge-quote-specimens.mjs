export function quoteSpecimens(kit) {
  const bylineGaps = { small: 9, regular: 8, large: 15 }
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ words: "We ship in two days.", emphasis })),
    { hard: "Long text", words: "We cut the month-end close from nine days to four." },
    { hard: "Empty text", words: "We close in four days.", person: "", role: "Finance Director" },
    { hard: "Number text", words: "1,248.75" },
  ]
  return cases.flatMap(({ hard, person = "Maya Chen", role = "", ...sample }) =>
    Object.entries(bylineGaps).map(([size, gap]) => {
      const props = { ...sample, person, role, size }
      const quote = kit.part("quote", props)
      const [words, byline] = quote.children
      const { chars, style } = byline.props.text
      const trailingLeading = person === "" ? 11 : 6
      const maxH = kit.labelSize(chars, style).h - trailingLeading
      const node = {
        ...quote,
        props: { ...quote.props, layout: { ...quote.props.layout, gap } },
        children: [words, { ...byline, props: { ...byline.props, sizing: { ...byline.props.sizing, maxH } } }],
      }
      return { hard, props, node, empty: person === "" }
    }),
  )
}
