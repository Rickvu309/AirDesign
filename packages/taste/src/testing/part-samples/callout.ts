import { originBox, plotFrame, type TemplateNode } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function calloutSpecimens(kit: Kit): readonly PartSample[] {
  const axis = { kind: "linear", min: 0, max: 1 } as const
  const x = 0.31
  const y = 0.5
  const cases: readonly (Case & { readonly text: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Awaiting pickup" })),
    { hard: "Long text", text: "Still waiting for inspection" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  const bar = (name: string, end: number, at: number) =>
    kit.part(
      "bar",
      { name, emphasis: "muted" },
      { sizing: { w: "fill", h: "fill" }, plot: { x: [0, end], y: [at - 0.06, at + 0.06] } },
    )
  const wrapLabel = (callout: TemplateNode): TemplateNode => {
    const [spot, room, leader] = callout.children as readonly [TemplateNode, TemplateNode, TemplateNode]
    const [tag] = room.children as readonly [TemplateNode]
    const wrapped = {
      ...tag,
      props: {
        ...tag.props,
        box: originBox(216, 0),
        sizing: { w: "fixed", h: "hug" },
        text: { ...(tag.props?.text as object), resize: "height" },
      },
    } as TemplateNode
    return { ...callout, children: [spot, { ...room, children: [wrapped] }, leader] }
  }
  return cases.map(({ hard, emphasis = "default", text }) => {
    const props = { emphasis, text, x, y }
    const children: TemplateNode[] = [
      bar("Top bar", x * 0.6, 0.78),
      bar("Middle bar", x, y),
      bar("Bottom bar", x * 0.8, 0.22),
    ]
    if (text !== "") {
      const callout = kit.part("callout", props, { plot: { x: [0, 1], y: [0, 1] } })
      children.push(hard === "Long text" ? wrapLabel(callout) : callout)
    }
    return {
      hard,
      props,
      node: plotFrame(
        "Callout on a chart",
        { box: originBox(420, 90), sizing: { w: "fixed", h: "fixed" }, x: axis, y: axis },
        children,
      ),
    }
  })
}
