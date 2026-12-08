import type { Kit } from "../../../parts/define-part.js"

export function donutCentre(kit: Kit, words: string, span: number, name = "Whole") {
  return kit.part(
    "label",
    { name, text: words, size: "caption", align: "center" },
    { plot: { x: [-span, span], y: 0 } },
  )
}
