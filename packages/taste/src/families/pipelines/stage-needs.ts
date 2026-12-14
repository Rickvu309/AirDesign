import type { Kit } from "../../parts/index.js"
import { type Link, labelIn, lineLabel, lineNeed, litLabel, type Refuse } from "./stage-wires.js"

export function gutterNeeds(
  {
    gutters,
    spaces,
    maxGutter,
    gutterFloor,
    gutterRoom,
    width,
    labelLines,
    verbs,
    stacked,
    laneStep,
    insets,
    endLabels,
    straight,
    laneStart,
    lanesWidth,
    labelRun,
    shorten,
    refuse,
  }: {
    readonly gutters: readonly (readonly Link[])[]
    readonly spaces: readonly number[]
    readonly maxGutter: number
    readonly gutterFloor: number
    readonly gutterRoom: number
    readonly width: number
    readonly labelLines: number
    readonly verbs: boolean
    readonly stacked: boolean
    readonly laneStep: number
    readonly insets: readonly number[]
    readonly endLabels: boolean
    readonly straight: (link: Link, group: readonly Link[]) => boolean
    readonly laneStart: (group: readonly Link[]) => number
    readonly lanesWidth: (group: readonly Link[]) => number
    readonly labelRun: number
    readonly shorten: (link: Link, room: number, lane?: readonly Link[]) => never
    readonly refuse: Refuse
  },
  kit: Kit,
): readonly number[] {
  const clearance = kit.number("{sizing.stageLayout.labelClearance}")
  const needs: number[] = []
  const gapMost = kit.number("{sizing.stageLayout.gapMax}")
  const wordSlack = kit.number("{sizing.stageService.wordSlack}")
  const compact = gutters.map((group, index) => {
    const space = spaces[index]!
    const long = group.find((link) => labelIn(link, maxGutter - space, kit, labelLines) === undefined)
    if (long !== undefined) shorten(long, maxGutter - space, group)
    let low = gutterFloor
    let high = Math.floor(maxGutter)
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if (group.every((link) => labelIn(link, middle - space, kit, labelLines) !== undefined)) high = middle
      else low = middle + 1
    }
    needs.push(low)
    const reach =
      kit.number("{sizing.stageLayout.bendBerths}") * clearance +
      kit.number("{sizing.stageService.headRoom}") +
      laneStep / 2
    const spanOf = (link: Link) =>
      kit.labelSize(
        litLabel(
          lineLabel(link, maxGutter - space, kit, { verbs }) ?? labelIn(link, low - space, kit, labelLines) ?? "",
        ),
      ).w
    const bent = (link: Link) => link.from.row !== link.to.row || link.from.slot !== link.to.slot
    const leg = Math.max(
      0,
      ...group
        .filter((link) => stacked && bent(link))
        .map((link) => {
          const out = group.filter(({ from }) => from === link.from).length > 1
          const into = group.filter(({ to }) => to === link.to).length > 1
          return out && !into
            ? spanOf(link) + reach - insets[index + 1]!
            : endLabels && link.from.stage > link.to.stage
              ? lineNeed(link, kit, { verbs }) +
                laneStart(group) +
                lanesWidth(group) +
                kit.number("{sizing.stageLayout.legBerths}") * clearance
              : 0
        }),
    )
    const turned = group.filter(
      (link) => !straight(link, group) && link.from.stage < link.to.stage && link.from.frame !== true,
    )
    const lanes =
      turned.length > 0 ? 2 * (laneStart(group) + lanesWidth(group) + clearance) + Math.max(...turned.map(spanOf)) : 0
    const two = Math.max(...group.map((link) => lineNeed(link, kit, { verbs }))) + space + 1
    return Math.max(
      leg,
      endLabels ? lanes : 0,
      two <= gutterRoom / Math.max(1, gutters.length) && (!stacked || two + 2 * labelRun <= gapMost - wordSlack)
        ? Math.max(low, two)
        : low,
    )
  })
  const gutterWidth = compact.reduce((sum, next) => sum + next, 0)
  if (gutterWidth > gutterRoom) {
    const widest = compact.indexOf(Math.max(...compact))
    const long = gutters[widest]!.find(
      (link) => labelIn(link, compact[widest]! - spaces[widest]! - 1, kit, labelLines) === undefined,
    )
    if (long !== undefined)
      shorten(long, compact[widest]! - spaces[widest]! - (gutterWidth - gutterRoom), gutters[widest]!)
    refuse(
      "elements",
      `the stage columns need ${String(Math.ceil(width + gutterWidth - gutterRoom))} px: split the flow`,
    )
  }
  return compact
}
