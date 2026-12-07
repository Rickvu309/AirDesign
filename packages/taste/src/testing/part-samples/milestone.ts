import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function milestoneSpecimens(kit: Kit): readonly PartSample[] {
  const regular = kit.number("{part.milestone.size}")
  const large = kit.number("{part.milestone.large}")
  const thickness = kit.number("{part.track.thickness}")
  const width = 320
  const railAt = (diameter: number) => 34 + regular / 2 - diameter / 2
  const at = (x: number, y: number, w: number, h: number, height: "fixed" | "hug" = "fixed"): Place => ({
    absolute: true,
    box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: height },
  })
  const cases: readonly (Case & { readonly text?: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis })),
    { hard: "Long text", text: "Warehouse receives its first inbound delivery" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, text, emphasis = "default" }) =>
    [Math.round(regular * 0.7), regular, large].map((diameter, column) => {
      const railY = column === 2 ? railAt(diameter) : 34
      const marker = (name: string, state: string, shape: string, x: number) =>
        kit.part(
          "milestone",
          { name, state, shape, emphasis, size: column === 2 ? "large" : "small" },
          at(x - diameter / 2, railY - diameter / 2, diameter, diameter),
        )
      const label = (text: string, x: number, w: number) =>
        kit.part("label", { name: text, text, size: "caption", align: "center", emphasis }, at(x, 60, w, 0, "hug"))
      const pairGap = column === 2 ? 14 : 48 - diameter
      const half = (diameter + pairGap) / 2
      const examples =
        hard === undefined
          ? [
              marker("Done dot", "done", "dot", 80 - half),
              marker("Done diamond", "done", "diamond", 80 + half),
              marker("Planned dot", "planned", "dot", 240 - half),
              marker("Planned diamond", "planned", "diamond", 240 + half),
              label("Done", 0, width / 2),
              label("Planned", width / 2, width / 2),
            ]
          : [marker("Milestone", "planned", "dot", width / 2), ...(text === "" ? [] : [label(text!, 0, width)])]
      return {
        props: { emphasis },
        hard,
        column,
        empty: text === "",
        node: {
          type: "frame",
          name: "Milestones on a rail",
          props: { ...at(0, 0, width, 126), absolute: false },
          children: [
            kit.part("track", { name: "Rail" }, at(16, railY - thickness / 2, width - 32, thickness)),
            ...examples,
          ],
        },
      }
    }),
  )
}
