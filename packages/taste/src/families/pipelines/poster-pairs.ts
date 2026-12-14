import type { Child } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { badge, type BadgeColors, type PosterSizes } from "../zones/index.js"
import type { Boxed, Rect } from "../zones/index.js"
import { type Channel, laneArrow } from "../zones/index.js"

export type PairedRoutes = {
  readonly drawn: readonly Child[]
  readonly routed: ReadonlySet<PosterLink>
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
  readonly segments: readonly Rect[]
}

type PosterLink = { readonly from: string; readonly to: string; readonly says: string; readonly over: string }

export function pairedRoutes(
  {
    links,
    cards,
    numberOf,
    keyFor,
  }: {
    readonly links: readonly PosterLink[]
    readonly cards: ReadonlyMap<string, Boxed>
    readonly numberOf: (link: PosterLink) => number
    readonly keyFor: (name: string) => string
  },
  kit: Kit,
  { badgeSide, clearance, badgeColors, text, badgeSideOf }: PosterSizes & { readonly badgeColors: BadgeColors },
): PairedRoutes {
  const drawn: Child[] = []
  const routed = new Set<PosterLink>()
  const lanes = new Map<string, readonly Channel[]>()
  const segments: Rect[] = []
  for (const forward of links) {
    const back = links.find(({ from, to }) => from === forward.to && to === forward.from)
    const left = cards.get(forward.from)?.at
    const right = cards.get(forward.to)?.at
    if (back === undefined || left === undefined || right === undefined || left.x + left.w >= right.x) continue
    routed.add(forward).add(back)
    const gap = right.x - left.x - left.w
    const third = kit.number("{layout.zonePoster.port.third}")
    const twoThirds = kit.number("{layout.zonePoster.port.twoThirds}")
    const lanesAt = [left.x + left.w + gap * third, left.x + left.w + gap * twoThirds] as const
    const below = left.y > right.y
    const port = (name: string) => kit.number(`{layout.posterPair.${name}}`)
    const flip = (share: number) => (below ? share : 1 - share)
    const ports =
      left.y === right.y
        ? { leave: port("level"), enter: port("level"), out: 1 - port("level"), home: 1 - port("level") }
        : { leave: flip(port("leave")), enter: flip(port("enter")), out: flip(port("out")), home: flip(port("home")) }
    const draw = (link: PosterLink, at: number, from: number, to: number, direction: "right" | "left") => {
      const name = `${keyFor(link.from)} to ${keyFor(link.to)}`
      const channels: readonly Channel[] = [{ axis: "x", at }]
      lanes.set(name, channels)
      drawn.push(
        laneArrow(kit.part("arrow", { name, from: keyFor(link.from), to: keyFor(link.to), direction }), channels, {
          from,
          to,
          labelAt: undefined,
        }),
      )
      const [start, end] = direction === "right" ? [left, right] : [right, left]
      const top = Math.min(start.y + start.h * from, end.y + end.h * to)
      const bottom = Math.max(start.y + start.h * from, end.y + end.h * to)
      segments.push({ x: at - clearance, y: top, w: 2 * clearance, h: bottom - top })
      return { name, top, bottom }
    }
    const mark = (link: PosterLink, name: string, x: number, y: number) => {
      const at = { x, y, w: badgeSide, h: badgeSide }
      segments.push(at)
      drawn.push(
        badge(
          `${name} step ${String(numberOf(link))}`,
          numberOf(link),
          at,
          badgeColors,
          text,
          badgeSideOf?.(numberOf(link)),
        ),
      )
    }
    const there = draw(forward, lanesAt[0], ports.leave, ports.enter, "right")
    const home = draw(back, lanesAt[1], ports.out, ports.home, "left")
    const [upper, lower] = below ? [there, home] : [home, there]
    const [upperLink, lowerLink] = below ? [forward, back] : [back, forward]
    mark(
      upperLink,
      upper.name,
      lanesAt[below ? 0 : 1] + (below ? clearance : -clearance - badgeSide),
      upper.top - clearance - badgeSide,
    )
    mark(
      lowerLink,
      lower.name,
      lanesAt[below ? 1 : 0] + (below ? -clearance - badgeSide : clearance),
      lower.bottom + clearance,
    )
  }
  return { drawn, routed, lanes, segments }
}
