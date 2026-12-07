import * as doom from "@airdesign/doom"

import type { Problem } from "./problem-words.js"

type Placed = { readonly id: doom.NodeId; readonly y: number; readonly grows: boolean }

function placedIn(fold: doom.Doom, slide: doom.NodeId, bottom: number): readonly Placed[] {
  return doom.childrenOf(fold, slide).flatMap((node) => {
    const box = doom.propOf(node, "box")
    if (box === undefined || box.y >= bottom || doom.propOf(node, "role") === "title") return []
    const grows = doom.propOf(node, "origin") !== undefined && doom.propOf(node, "sizing")?.h === "hug"
    return [{ id: node.id, y: box.y, grows }]
  })
}

function slideScript(fold: doom.Doom, problem: Extract<Problem, { code: "empty-band" }>): string | undefined {
  const placed = placedIn(fold, problem.node, problem.area.y)
  const block = placed.filter(({ grows }) => grows).sort((a, b) => b.y - a.y)[0]
  if (block === undefined) return undefined
  const under = placed.filter(({ id, y }) => id !== block.id && y > block.y).map(({ id }) => id)
  const target = JSON.stringify(block.id)
  return `{
  const was = get({ target: ${target} }).box.h
  const under = ${JSON.stringify(under)}.map((id) => ({ id, y: get({ target: id }).box.y }))
  update({ target: ${target}, box: { h: Math.round(was + ${String(Math.round(problem.area.h))}) } })
  update({ target: ${target}, props: {} })
  const grown = get({ target: ${target} }).box.h - was
  for (const { id, y } of under) update({ target: id, box: { y: y + grown } })
}`
}

export function fillScript(fold: doom.Doom, problems: readonly Problem[]): string {
  return problems
    .flatMap((problem) =>
      problem.code === "empty-band" && problem.side === "bottom" ? (slideScript(fold, problem) ?? []) : [],
    )
    .join("\n")
}
