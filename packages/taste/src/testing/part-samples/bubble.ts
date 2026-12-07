import { originBox, rowFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const sizes = [
  { diameter: 26, value: "10" },
  { diameter: 52, value: "40" },
  { diameter: 78, value: "90" },
]
const cases = [
  { words: "North hub" },
  { words: "**North hub**", emphasis: "emphasised" },
  { words: "North hub", emphasis: "muted" },
  { hard: "Long text", words: "Northern distribution and fulfilment centre" },
  { hard: "Empty text", words: "" },
  { hard: "Number text" },
]

export function bubbleSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ hard, words, emphasis = "default" }) =>
    sizes.map(({ diameter, value }, column) => {
      const props = { emphasis }
      const caption = words ?? value
      return {
        hard,
        props,
        column,
        empty: caption === "",
        node: rowFrame("Bubble sample", { sizing: { w: "hug", h: "hug" }, gap: 16, align: "center-left" }, [
          kit.part("bubble", props, { box: originBox(diameter, diameter), sizing: { w: "fixed", h: "fixed" } }),
          ...(caption === ""
            ? []
            : [
                kit.part(
                  "label",
                  { text: caption, size: "caption", fit: "wrap", emphasis: emphasis === "muted" ? "muted" : "default" },
                  { box: originBox(232, 0), sizing: { w: "fixed", h: "hug" } },
                ),
              ]),
        ]),
      }
    }),
  )
}
