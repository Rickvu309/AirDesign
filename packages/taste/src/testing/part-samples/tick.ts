import { originBox, plotFrame, type TemplateNode } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const tickWidths = [440, 480, 520]
const tickSpan = { min: -12, max: 112 }

export function tickSpecimens(kit: Kit): readonly PartSample[] {
  const positions = [0, 25, 50, 75, 100]
  const percent = positions.map((at) => `${at}%`)
  const cases: readonly (Case & { readonly labels: readonly string[]; readonly at: readonly number[] })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, labels: percent, at: positions })),
    { hard: "Long text", labels: ["Pilot", "Rollout to every sales region", "Review"], at: [0, 50, 100] },
    { hard: "Empty text", labels: ["0%", "25%", "", "75%", "100%"], at: positions },
    { hard: "Number text", labels: ["200", "400", "600", "800", "1,000"], at: positions },
  ]
  return cases.flatMap(({ hard, emphasis = "default", labels, at }) => {
    const ticks = at.map((position, index) => {
      const tick = kit.part(
        "tick",
        {
          name: `Tick ${position}`,
          text: labels[index],
          side: "bottom",
          spacing: "close",
          mark: "long",
          emphasis: emphasis === "emphasised" && position !== 50 ? "muted" : emphasis,
        },
        { plot: { x: position, y: 0 } },
      )
      if (hard !== "Long text" || position !== 50) return tick
      const [mark, label] = tick.children as readonly [TemplateNode, TemplateNode]
      const { text } = label.props as { readonly text: { readonly paras: readonly object[] } }
      const wrapped = {
        ...label,
        props: {
          ...label.props,
          box: originBox(168, 0),
          sizing: { w: "fixed", h: "hug" } as const,
          text: { ...text, resize: "height", paras: text.paras.map((para) => ({ ...para, align: "center" })) },
        },
      }
      return { ...tick, children: [mark, wrapped as unknown as TemplateNode] }
    })
    const rail = kit.part("value-axis", {
      side: "bottom",
      at: 0,
      baseline: "default",
      baselineSpan: [0, 100],
      ticks: [],
    })
    return tickWidths.map((width, column) => ({
      hard,
      column,
      props: { emphasis },
      node: plotFrame(
        "Tick scale",
        {
          box: originBox(width, 84),
          sizing: { w: "fixed", h: "fixed" },
          x: { kind: "linear", ...tickSpan },
          y: { kind: "linear", min: 0, max: 1 },
        },
        [rail, ...ticks],
      ),
    }))
  })
}
