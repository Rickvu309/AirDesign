import type { Kit } from "../../parts/index.js"
import { type Cell, level, type Link, plain } from "./stage-wires.js"
import type { Channel } from "../zones/index.js"

export { level }

export const stacked = (column: readonly Cell[], from: Cell, to: Cell) =>
  to.stage === from.stage && Math.abs(column.indexOf(from) - column.indexOf(to)) === 1

export function stageTurns(edges: readonly Link[], stages: number, turns: boolean, returns = false) {
  const levels = new Set(
    edges.filter(({ from, to }) => (turns && level(from, to)) || (returns && to.stage === from.stage - 1)),
  )
  const gutters = Array.from({ length: stages - 1 }, (_, rank) =>
    edges.filter(
      (link) => (link.from.stage === rank && link.to.stage > rank) || (levels.has(link) && link.to.stage === rank),
    ),
  )
  const loops = edges.filter((link) => link.from.stage > link.to.stage && !levels.has(link))
  const drops = edges.filter(({ from, to }) => from.stage === to.stage)
  return { gutters, loops, drops }
}

export function turnLinks(drops: readonly Link[], labelOf: (link: Link) => string, kit: Kit) {
  const labels = new Map(drops.map((link) => [link.name, labelOf(link)]))
  const label = (link: Link) => labels.get(link.name)!
  return {
    shortfalls: (rowAt: (cell: Cell) => number, cardHeight: number, room: number) =>
      drops.map(
        (link) =>
          kit.labelSize(label(link)).h +
          room +
          kit.number("{sizing.stageService.turnRun}") -
          (Math.abs(rowAt(link.to) - rowAt(link.from)) - cardHeight),
      ),
    arrows: (
      y: (cell: Cell) => number,
      keyFor: (name: string) => string,
      lanes: Map<string, readonly Channel[]>,
      lit: ReadonlySet<string> = new Set(),
      lower: (name: string) => string = keyFor,
    ) =>
      drops.map((link) => {
        lanes.set(link.name, [])
        const down = y(link.to) > y(link.from)
        return kit.part("arrow", {
          name: link.name,
          from: down ? lower(link.from.part.name) : keyFor(link.from.part.name),
          to: down ? keyFor(link.to.part.name) : lower(link.to.part.name),
          direction: y(link.to) > y(link.from) ? "down" : "up",
          route: "straight",
          treatment: "route",
          label: plain(label(link)),
          ...(lit.has(link.name) ? { emphasis: "emphasised" } : {}),
        })
      }),
  }
}
