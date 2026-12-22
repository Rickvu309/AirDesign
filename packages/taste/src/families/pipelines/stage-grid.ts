import { advise, quote } from "../../tree/index.js"
import { level, stacked } from "./stage-turns.js"
import { checkDrop } from "./stage-drops.js"
import { keysFor, layersOf } from "../zones/index.js"
import type { Cell, Link } from "./stage-wires.js"
import type { StageLayoutInput } from "./stage-layout.js"

export function stageGrid({
  parts,
  links,
  refuse,
  limits = { most: parts.length, across: parts.length },
  returnsAnywhere = false,
  frameEnds = false,
  turns = false,
  drops = false,
}: Pick<StageLayoutInput, "parts" | "links" | "refuse" | "limits" | "turns" | "drops"> & {
  readonly returnsAnywhere?: boolean
  readonly frameEnds?: boolean
}) {
  const stages = layersOf(parts, { ...limits, advised: true }, refuse)
  const rows = [...new Set(parts.map(({ lane }) => lane?.trim() ?? ""))]
  const namedRows = rows.some((row) => row !== "")
  const rowNames = rows.map((row) => row || "Unassigned")
  const keyFor = keysFor(parts, stages)
  const cells = stages.map((stage, column) =>
    rows.map((row, lane) =>
      parts
        .filter((part) => part.layer.trim() === stage && (part.lane?.trim() ?? "") === row)
        .map((part, slot): Cell => ({ stage: column, row: lane, slot, part })),
    ),
  )
  const frames = stages.map((stage, column): Cell => ({
    stage: column,
    row: rows.length - 1,
    slot: Number.POSITIVE_INFINITY,
    part: { name: stage, layer: stage, type: "", technology: "", does: "" },
    frame: true,
  }))
  const byName = new Map([
    ...cells.flat(2).map((cell) => [cell.part.name.trim(), cell] as const),
    ...(frameEnds ? frames.map((cell) => [cell.part.name, cell] as const) : []),
  ])
  const cellOf = (name: string) =>
    byName.get(name.trim()) ?? refuse("links", `${name} is no part: add it to elements, or fix its spelling`)
  const joined = new Set<string>()
  const sent = links.map((link) => JSON.stringify(link))
  const edges = links.map(({ from: source, to: target, says = "", over }, at): Link => {
    const earlier = sent.indexOf(sent[at]!)
    if (earlier < at)
      refuse(
        `links[${String(at)}]`,
        `links[${String(at)}] repeats links[${String(earlier)}]; remove it or make it different.`,
      )
    const from = cellOf(source)
    const to = cellOf(target)
    const name = `${keyFor(source)} to ${keyFor(target)}`
    if (joined.has(name)) refuse("links", `${name} is linked twice: say both in one label`)
    joined.add(name)
    const turn = turns && stacked(cells[from.stage]!.flat(), from, to)
    if ((to.stage === from.stage && !turn && !drops) || to.stage > from.stage + 1)
      refuse("links", `${name} must join neighbouring stages: move a part or connect through the intervening stage`)
    if (to.stage === from.stage && !turn) checkDrop({ name, from, to }, cells, refuse)
    if (to.stage < from.stage && !returnsAnywhere && !(turns && level(from, to)))
      for (const { stage, row, slot, part } of [from, to].filter((cell) => cell.frame !== true)) {
        const column = cells[stage]!
        if (slot < column[row]!.length - 1 || column.slice(row + 1).some((cell) => cell.length > 0))
          refuse("links", `${name}: move ${quote(part.name)} to the bottom of its stage so the return clears the cards`)
      }
    if (says.trim().split(/\s+/).length < 2)
      advise(
        "links",
        "block-form",
        `${name}: use two words or more in says to name what moves or changes, such as "Reads sales".`,
      )
    if (over.trim() === "")
      advise("links", "block-form", `${name}: use over to name how it travels, such as S3 or SQL.`)
    return { name, from, to, says: says.trim(), over: over.trim() }
  })
  return { parts, stages, rows, namedRows, rowNames, keyFor, cells, edges }
}
