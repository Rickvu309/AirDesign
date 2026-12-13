import { type Child, drawBlock, type TemplateNode } from "../../tree/index.js"

const zoneInk = "{opacity.zoneService.boundary}"

export type Dash = "dash" | "dot"

export function dashedLines(lines: readonly Child[], dashes: ReadonlyMap<string, Dash>): readonly Child[] {
  return lines.map((line) => {
    const dash = dashes.get(line.name)
    if (line.type === "frame" || dash === undefined) return line
    const stroke = line.props?.stroke
    if (typeof stroke !== "object") return line
    return drawBlock({ ...line, props: { ...line.props, stroke: { ...stroke, dash } } })
  })
}

export function solidZone<T extends Child>(node: T): T | ReturnType<typeof drawBlock> {
  if (node.type !== "frame" || !("props" in node) || node.props === undefined) return node
  const { stroke, strokes } = node.props as TemplateNode["props"] & object
  if (typeof stroke !== "object" || stroke.dash === "solid" || !Array.isArray(strokes)) return node
  return drawBlock({
    type: node.type,
    name: node.name,
    props: {
      ...node.props,
      stroke: { ...stroke, dash: "solid" },
      strokes: strokes.map((paint) => ({ ...paint, opacity: zoneInk })),
    },
    children: (node.children ?? []) as readonly TemplateNode[],
  } as TemplateNode)
}
