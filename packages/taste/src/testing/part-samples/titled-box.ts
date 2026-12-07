import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function titledBoxSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly title: string; readonly text: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({
      emphasis,
      title: "Delivery performance",
      text: "Orders arrive on time.",
    })),
    {
      hard: "Long text",
      title: "Delivery by region",
      text: "Orders reach customers on time across all delivery zones.",
    },
    { hard: "Empty text", title: "Delivery performance", text: "" },
    { hard: "Number text", title: "98.6%", text: "Orders arrive on time." },
  ]
  const sizes = [
    { size: "caption", w: 344 },
    { size: "small", w: 408 },
    { size: "regular", w: 570 },
  ]
  return cases.flatMap(({ hard, emphasis = "default", title, text }) =>
    sizes.map(({ size, w }) => {
      const props = { emphasis, title, size, spacing: "compact", treatment: "strip" }
      const node = kit.part("titled-box", props, {
        box: { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        children:
          text === "" ? [] : [kit.part("caption", { text, size: "compact", ink: "inherit", lastWords: "together" })],
      })
      return { hard, props, node, empty: text === "" }
    }),
  )
}
