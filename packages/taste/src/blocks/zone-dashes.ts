import { type Child, drawBlock } from "../block-tree.js"

export function dashedLines(lines: readonly Child[], names: ReadonlySet<string>): readonly Child[] {
  return lines.map((line) => {
    if (line.type === "frame" || !names.has(line.name)) return line
    const stroke = line.props?.stroke
    if (typeof stroke !== "object") return line
    return drawBlock({ ...line, props: { ...line.props, stroke: { ...stroke, dash: "dash" } } })
  })
}
