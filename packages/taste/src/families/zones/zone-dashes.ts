import { type Child, drawBlock } from "../../block-tree.js"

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
