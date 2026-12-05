export function chevronSpecimens(kit) {
  const cases = [
    { text: "Log samples" },
    { text: "Run tests", emphasis: "emphasised" },
    { text: "Verify results", emphasis: "muted", tone: "quiet" },
    { hard: "Long text", text: "Check invoice totals\nbefore paying vendors" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return [348, 408, 492].flatMap((w, column) =>
    cases.map(({ hard, ...sample }) => {
      const height = column === 0 && hard !== "Long text" ? "short" : "regular"
      const width = column === 0 && hard === "Long text" ? 420 : w
      const props = { tone: "light", ...sample, height }
      const h = kit.number(height === "short" ? "{part.chevron.height.short}" : "{part.chevron.height}")
      const node = kit.part("chevron", props, {
        box: { x: 0, y: 0, w: width, h, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
      })
      return { hard, props, node, column }
    }),
  )
}
