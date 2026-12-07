function sizeText(node, size) {
  const { text } = node.props
  const spans = text.spans.length === 0 ? [{ end: text.chars.length }] : text.spans
  return { ...node, props: { ...node.props, text: { ...text, spans: spans.map((span) => ({ ...span, size })) } } }
}

const emptyHeight = 64

export function tileSpecimens(kit) {
  const sizes = [
    { w: 248, h: 112, inset: "{space.200}", labelSize: "{size.24}", valueSize: "{size.32}" },
    { w: 312, h: 128, inset: "{space.250}", labelSize: "{size.28}", valueSize: "{size.40}" },
    { w: 450, h: 136, inset: "{space.300}", labelSize: "{size.32}", valueSize: "{size.48}" },
  ]
  const cases = [
    { surface: "neutral", label: "Clothing", value: "126" },
    { emphasis: "emphasised", label: "Clothing", value: "126" },
    { emphasis: "muted", label: "Clothing", value: "126" },
    { hard: "Long text", surface: "neutral", label: "Accessories for cold\u2011weather travel and overnight trips" },
    { hard: "Empty text", surface: "neutral" },
    { hard: "Number text", surface: "neutral", label: "Net sales ($)", value: "1,248.75" },
  ]
  return cases.flatMap(({ hard, surface = "filled", emphasis = "default", label, value }) =>
    sizes.map(({ w, h, inset, labelSize, valueSize }, column) => {
      const props = { surface, emphasis }
      const on = emphasis === "emphasised" ? "accent" : "page"
      const ink = emphasis === "muted" ? "muted" : "default"
      const children = label ? [kit.part("label", { text: label, size: "small", emphasis: ink, on })] : []
      if (value)
        children.push(
          kit.part("label", {
            name: "Value",
            text: value,
            size: "heading-compact",
            figures: "tabular",
            fit: "hug",
            emphasis: ink,
            on,
          }),
        )
      const node = kit.part("tile", props, {
        box: { x: 0, y: 0, w, h: label === undefined ? emptyHeight : h, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "column",
          gap: "{space.050}",
          padding: { t: 0, r: inset, b: 0, l: inset },
          align: "center-left",
        },
        children,
      })
      const sizedChildren = node.children.map((child) =>
        sizeText(child, child.name === "Value" ? valueSize : labelSize),
      )
      return { hard, props, node: { ...node, children: sizedChildren }, column, empty: label === undefined }
    }),
  )
}
