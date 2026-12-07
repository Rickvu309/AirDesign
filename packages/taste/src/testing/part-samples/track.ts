import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { PartSample, SampleNode } from "./sample.js"

export function trackSpecimens(kit: Kit): readonly PartSample[] {
  const thickness = kit.number("{part.track.thickness}")
  const gap = 10
  const at = (x: number, y: number, w: number, h: number, height: "fixed" | "hug" = "fixed"): Place => ({
    absolute: true,
    box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: height },
  })
  const caption = "Manual review with a second approval"
  return [232, 340, 496].flatMap((span, column) => {
    const rail = (emphasis: string) => kit.part("track", { emphasis }, at(0, 0, span, thickness))
    const words = (
      text: string,
      align: string,
      { size = "caption", emphasis = "default" }: { readonly size?: string; readonly emphasis?: string } = {},
    ) => kit.part("label", { name: text, text, size, align, emphasis }, at(0, thickness + gap, span, 0, "hug"))
    const sample = (
      children: readonly SampleNode[],
      {
        emphasis = "default",
        hard,
        empty,
        height,
      }: { readonly emphasis?: string; readonly hard?: string; readonly empty?: boolean; readonly height: number },
    ): PartSample => ({
      props: { emphasis },
      hard,
      empty,
      column,
      node: {
        type: "frame",
        name: "Straight track",
        props: { ...at(0, 0, span, height), absolute: false },
        children,
      },
    })
    const labelY = thickness + gap
    return [
      ...["default", "emphasised", "muted"].map((emphasis) => {
        const labels = { emphasis: emphasis === "muted" ? "muted" : "default" }
        return sample([rail(emphasis), words("Low", "left", labels), words("High", "right", labels)], {
          emphasis,
          height: labelY + 28,
        })
      }),
      sample([rail("default"), words(caption, "left", { size: "small" })], {
        hard: "Long text",
        height: labelY + 56,
      }),
      sample([rail("default")], { hard: "Empty text", empty: true, height: thickness }),
      sample([rail("default"), words("48.2%", "center")], { hard: "Number text", height: labelY + 28 }),
    ]
  })
}
