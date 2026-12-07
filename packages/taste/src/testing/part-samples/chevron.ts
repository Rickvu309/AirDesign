import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

export function chevronSpecimens(kit: Kit): readonly PartSample[] {
  const cases = [
    { text: "Log samples" },
    { text: "Run tests", emphasis: "emphasised" },
    { text: "Verify results", emphasis: "muted", tone: "quiet" },
    { hard: "Long text", text: "Check invoice totals\nbefore paying vendors" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  const h = kit.number("{part.chevron.height}")
  return [432, 408, 456].flatMap((width, column) =>
    cases.map(({ hard, ...sample }) => {
      const props = { tone: "light", ...sample }
      const node = kit.part("chevron", props, {
        box: { x: 0, y: 0, w: width, h, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
      })
      return { hard, props, node, column }
    }),
  )
}
