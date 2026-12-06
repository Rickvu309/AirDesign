export function tileSpecimens(kit) {
  const sizes = [
    { w: 248, h: 108, inset: "{space.200}", label: "small" },
    { w: 312, h: 120, inset: "{space.250}", label: "small" },
    { w: 672, h: 188, inset: "{space.300}", label: "regular", dial: true },
  ]
  const cases = [
    { surface: "neutral", label: "Clothing", value: "126" },
    { emphasis: "emphasised", label: "Clothing", value: "126" },
    { emphasis: "muted", label: "Clothing", value: "126" },
    { hard: "Long text", surface: "neutral", label: "Accessories for cold-weather travel", long: true },
    { hard: "Empty text", surface: "neutral" },
    { hard: "Number text", surface: "neutral", label: "Net sales ($)", value: "1,248.75" },
  ]
  return cases.flatMap(({ hard, surface = "filled", emphasis = "default", label, value, long: sentence }) =>
    sizes.map(({ w, h, inset, dial, label: labelSize }, column) => {
      const props = { surface, emphasis }
      const on = emphasis === "emphasised" ? "accent" : "page"
      const ink = emphasis === "muted" ? "muted" : "default"
      const caption = sentence && dial ? "heading" : labelSize
      const children = label ? [kit.part("label", { text: label, size: caption, emphasis: ink, on })] : []
      if (value)
        children.push(
          dial
            ? kit.part("value-label", {
                name: "Value",
                text: value,
                treatment: "dial",
                side: "none",
                emphasis: ink,
                on,
              })
            : kit.part("label", {
                name: "Value",
                text: value,
                size: "heading-compact",
                figures: "tabular",
                emphasis: ink,
                on,
              }),
        )
      const node = kit.part("tile", props, {
        box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "column",
          gap: "{space.050}",
          padding: { t: 0, r: inset, b: 0, l: inset },
          align: "center-left",
        },
        children,
      })
      return { hard, props, node, column, empty: label === undefined }
    }),
  )
}
