import type { Kit } from "../../parts/index.js"
import { converging, labelIn, type Link, lineLabel, oneLine, sideBySide } from "./stage-wires.js"

export function gutterLabels(
  {
    gutters,
    gaps,
    spaces,
    insets,
    stacked,
    endLabels,
    laneStart,
    lanesWidth,
    laneStep,
    verbs,
    labelLines,
    shorten,
  }: {
    readonly gutters: readonly (readonly Link[])[]
    readonly gaps: readonly number[]
    readonly spaces: readonly number[]
    readonly insets: readonly number[]
    readonly stacked: boolean
    readonly endLabels: boolean
    readonly laneStart: (group: readonly Link[]) => number
    readonly lanesWidth: (group: readonly Link[]) => number
    readonly laneStep: number
    readonly verbs: boolean
    readonly labelLines: number
    readonly shorten: (link: Link, room: number, lane?: readonly Link[]) => never
  },
  kit: Kit,
): readonly ReadonlyMap<string, string>[] {
  const clearance = kit.number("{sizing.stageLayout.labelClearance}")
  const legRoom = kit.number("{sizing.stageLayout.legBerths}") * clearance
  return gutters.map((group, index) => {
    const room = gaps[index]! - spaces[index]!
    return new Map(
      group.map((link) => [
        link.name,
        (stacked && sideBySide(link, group) ? oneLine(link, room, kit, verbs) : undefined) ??
          (endLabels && link.from.stage > link.to.stage
            ? (lineLabel(link, gaps[index]! - laneStart(group) - lanesWidth(group) - legRoom, kit, { verbs }) ??
              labelIn(link, gaps[index]! - laneStart(group) - lanesWidth(group) - legRoom, kit, labelLines))
            : undefined) ??
          (stacked && converging(link, group)
            ? (lineLabel(link, room - legRoom - laneStep / 2, kit, { verbs }) ??
              labelIn(link, room - legRoom - laneStep / 2, kit, labelLines))
            : undefined) ??
          lineLabel(
            link,
            room +
              (stacked
                ? Math.min(insets[index]!, insets[index + 1]!) -
                  2 * clearance -
                  kit.number("{sizing.stageService.headRoom}")
                : 0),
            kit,
            { verbs },
          ) ??
          labelIn(link, room, kit, labelLines) ??
          shorten(link, room, group),
      ]),
    )
  })
}
