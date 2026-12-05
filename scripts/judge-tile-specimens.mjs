export function tileSpecimens(kit) {
  const metric = [
    { w: 248, h: 108, inset: "{space.200}" },
    { w: 312, h: 120, inset: "{space.250}" },
    { w: 520, h: 124, inset: "{space.200}", dial: true },
  ]
  const long = [
    { w: 248, h: 96, inset: "{space.200}", label: "small" },
    { w: 456, h: 96, inset: "{space.200}", label: "small" },
    { w: 640, h: 112, inset: "{space.200}", label: "regular" },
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
    (sentence ? long : metric).map(({ w, h, inset, dial, label: labelSize = "small" }, column) => {
      const props = { surface, emphasis }
      const on = emphasis === "emphasised" ? "accent" : "page"
      const ink = emphasis === "muted" ? "muted" : "default"
      const children = label ? [kit.part("label", { text: label, size: labelSize, emphasis: ink, on })] : []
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
