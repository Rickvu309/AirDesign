import type { Link } from "./stage-wires.js"

export function endLabelling({
  endLabels,
  laneStep,
  clearance,
  inset,
  labelRun,
}: {
  readonly endLabels: boolean
  readonly laneStep: number
  readonly clearance: number
  readonly inset: number
  readonly labelRun: number
}) {
  const straight = (link: Link, group: readonly Link[]) =>
    endLabels &&
    link.from.frame !== true &&
    link.to.frame !== true &&
    link.from.row === link.to.row &&
    link.from.slot === link.to.slot &&
    group.filter(({ from, to }) => from === link.from || to === link.to).length === 1
  const bent = (group: readonly Link[]) => group.filter((link) => !straight(link, group))
  const lanesWidth = (group: readonly Link[]) => Math.max(0, bent(group).length - 1) * laneStep
  const laneStart = (group: readonly Link[]) =>
    clearance / 2 + (group.some(({ from }) => from.frame === true) ? inset : 0)
  const spaceOf = (group: readonly Link[]) =>
    endLabels && bent(group).length > 0
      ? laneStart(group) + lanesWidth(group) + 2 * labelRun
      : clearance + lanesWidth(group)
  return { straight, lanesWidth, laneStart, spaceOf }
}
