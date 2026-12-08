import type { Kit } from "../../parts/define-part.js"
import { type Cell, level, type Link } from "./stage-wires.js"
import type { Channel } from "../zones/zone-links.js"

export { level }

export const stacked = (column: readonly Cell[], from: Cell, to: Cell) =>
  to.stage === from.stage && Math.abs(column.indexOf(from) - column.indexOf(to)) === 1

export function stageTurns(edges: readonly Link[], stages: number, turns: boolean) {
  const levels = new Set(turns ? edges.filter(({ from, to }) => level(from, to)) : [])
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
        (link) => kit.labelSize(label(link)).h + room - (Math.abs(rowAt(link.to) - rowAt(link.from)) - cardHeight),
      ),
    arrows: (y: (cell: Cell) => number, keyFor: (name: string) => string, lanes: Map<string, readonly Channel[]>) =>
      drops.map((link) => {
        lanes.set(link.name, [])
        return kit.part("arrow", {
          name: link.name,
          from: keyFor(link.from.part.name),
          to: keyFor(link.to.part.name),
          direction: y(link.to) > y(link.from) ? "down" : "up",
          route: "straight",
          label: label(link),
        })
      }),
  }
}
