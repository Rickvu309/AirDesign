import type { Kit } from "../../parts/index.js"
import type { Channel } from "../zones/index.js"
import { bendAt, fans, labelOn, liftedReturns } from "./stage-spots.js"
import { type Cell, drawWire, forwardWires, gutterLanes, type Link, litLabel, type Refuse } from "./stage-wires.js"

type Gutters = {
  readonly gutters: readonly (readonly Link[])[]
  readonly labels: readonly ReadonlyMap<string, string>[]
  readonly y: (cell: Cell) => number
  readonly cardHeight: number
  readonly stacked: boolean
  readonly clearance: number
  readonly top: number
  readonly diagramHeight: number
  readonly refuse: Refuse
  readonly xs: readonly number[]
  readonly widths: readonly number[]
  readonly gaps: readonly number[]
  readonly endLabels: boolean
  readonly laneStep: number
  readonly laneStart: (group: readonly Link[]) => number
  readonly lanesWidth: (group: readonly Link[]) => number
  readonly straight: (wire: Link, group: readonly Link[]) => boolean
  readonly pad: number
  readonly insets: readonly number[]
  readonly across: (cell: Cell, fraction: number) => number
  readonly keyFor: (name: string) => string
  readonly litLinks: ReadonlySet<string>
  readonly lanes: Map<string, readonly Channel[]>
}

export function gutterArrows(
  {
    gutters,
    labels,
    y,
    cardHeight,
    stacked,
    clearance,
    top,
    diagramHeight,
    refuse,
    xs,
    widths,
    gaps,
    endLabels,
    laneStep,
    laneStart,
    lanesWidth,
    straight,
    pad,
    insets,
    across,
    keyFor,
    litLinks,
    lanes,
  }: Gutters,
  kit: Kit,
) {
  return gutters.flatMap((group, column) => {
    const reach = {
      most: kit.number("{sizing.stageService.portSpread}"),
      edge: kit.number("{sizing.stageService.portReach}"),
    }
    const mixed = group.some((each) => each.from.stage > each.to.stage)
    const touches = (cell: Cell) => group.filter(({ from, to }) => from === cell || to === cell).length
    const quiet = !mixed
      ? undefined
      : Math.max(...group.map((each) => touches(each.from.stage < each.to.stage ? each.from : each.to))) >
          Math.max(...group.map((each) => touches(each.from.stage < each.to.stage ? each.to : each.from)))
        ? ("right" as const)
        : ("left" as const)
    const wires = gutterLanes(
      liftedReturns(
        forwardWires(group, y, stacked ? reach : undefined),
        y,
        cardHeight,
        (wire) => kit.labelSize(litLabel(labels[column]!.get(wire.name)!)).h + 2 * clearance,
        { top, bottom: diagramHeight },
      ),
      y,
      cardHeight,
      refuse,
    )
    return wires.map((wire, index) => {
      const offset = (index - (wires.length - 1) / 2) * laneStep
      const start = xs[column]! + widths[column]!
      const inset = insets[column + 1]!
      const own = insets[column]!
      const turning = wires.filter((each) => !straight(each, group))
      const at = endLabels
        ? start +
          laneStart(group) +
          Math.max(
            0,
            turning.findIndex(({ name }) => name === wire.name),
          ) *
            laneStep
        : mixed
          ? quiet === "right"
            ? start + (index + 1) * kit.number("{sizing.stageService.channelGap}")
            : start + gaps[column]! - (wires.length - index) * kit.number("{sizing.stageService.channelGap}")
          : group.length === 1
            ? Math.min(
                start + gaps[column]! - clearance,
                start -
                  (wire.from.frame === true ? -pad : own) +
                  kit.labelSize(litLabel(labels[column]!.get(wire.name)!)).w +
                  kit.number("{sizing.stageService.labelReach}") * clearance,
              )
            : fans(wire, group).out && !fans(wire, group).into && wire.from.stage < wire.to.stage
              ? Math.max(
                  start + bendAt(wire, group, gaps[column]!, clearance) + offset,
                  xs[column + 1]! +
                    (wire.to.frame === true ? -pad : inset) -
                    kit.number("{sizing.stageService.headRoom}") -
                    kit.labelSize(litLabel(labels[column]!.get(wire.name)!)).w -
                    kit.number("{sizing.stageService.labelReach}") * clearance,
                )
              : fans(wire, group).into && wire.from.stage < wire.to.stage
                ? Math.min(
                    Math.max(
                      start + bendAt(wire, group, gaps[column]!, clearance) + offset,
                      start +
                        kit.labelSize(litLabel(labels[column]!.get(wire.name)!)).w +
                        kit.number("{sizing.stageService.labelReach}") * clearance,
                    ),
                    xs[column + 1]! + kit.number("{sizing.stageService.wordSlack}") / 2 - clearance,
                  )
                : wire.from.row === wire.to.row && wire.from.slot === wire.to.slot
                  ? start + bendAt(wire, group, gaps[column]!, clearance) + offset
                  : Math.min(
                      start + gaps[column]! - 2 * clearance,
                      Math.max(
                        start + bendAt(wire, group, gaps[column]!, clearance) + offset,
                        start +
                          kit.labelSize(litLabel(labels[column]!.get(wire.name)!)).w +
                          kit.number("{sizing.stageLayout.bendBerths}") * clearance,
                      ),
                    )
      const labelX =
        turning.length === 0
          ? start + gaps[column]! / 2
          : (start + laneStart(group) + lanesWidth(group) + start + gaps[column]!) / 2
      const channels: readonly Channel[] = [{ axis: "x", at }]
      lanes.set(wire.name, channels)
      const dy = Math.abs(y(wire.from) + cardHeight * wire.start - y(wire.to) - cardHeight * wire.end)
      const back = wire.from.stage > wire.to.stage
      const [low, high] = back ? [wire.to, wire.from] : [wire.from, wire.to]
      const left = at - xs[column]! - widths[column]! + (low.frame === true ? -pad : insets[low.stage]!)
      const right = xs[column + 1]! - at + (high.frame === true ? -pad : insets[high.stage]!)
      const span = kit.labelSize(litLabel(labels[column]!.get(wire.name)!)).w
      const inGutter = dy < 1 && span + 2 * clearance <= gaps[column]!
      const lo = start + (low.frame === true ? pad : 0) + clearance + span / 2
      const hi = start + gaps[column]! - (high.frame === true ? pad : 0) - clearance - span / 2
      const clear =
        dy < 1
          ? back
            ? lo
            : Math.max(lo, hi)
          : back
            ? Math.min(
                at + kit.number("{sizing.stageLayout.bendBerths}") * clearance + span / 2,
                at + right - kit.number("{sizing.stageLayout.edgeBerths}") * clearance - span / 2,
              )
            : Math.max(labelX, at + 2 * clearance + span / 2)
      const labelAt = endLabels
        ? (back ? at + right - clear : left + dy + clear - at) / (left + dy + right)
        : labelOn(clearance, {
            berth: kit.number("{sizing.stageLayout.bendBerths}") * clearance,
            head: kit.number("{sizing.stageService.headRoom}"),
            start: inGutter
              ? back
                ? -(start + gaps[column]!)
                : start
              : back
                ? -(at + right)
                : at - left + (low.frame === true ? -pad : clearance),
            end: inGutter
              ? back
                ? -start
                : start + gaps[column]!
              : back
                ? -(at - left + (low.frame === true ? -pad : insets[low.stage]!))
                : at + right,
            at: back ? -at : at,
            left: back ? right : left,
            right: back ? left : right,
            dy,
            side:
              quiet !== undefined
                ? (quiet === "right") !== back
                  ? "right"
                  : "left"
                : fans(wire, group).into
                  ? "left"
                  : fans(wire, group).out
                    ? "right"
                    : "longer",
            span: kit.labelSize(litLabel(labels[column]!.get(wire.name)!)).w,
          })
      const ends = { ...wire, start: across(wire.from, wire.start), end: across(wire.to, wire.end) }
      return drawWire(ends, keyFor, labels[column]!.get(wire.name)!, channels, labelAt, kit, {
        lit: litLinks.has(wire.name),
      })
    })
  })
}
