import type { NodeId, Rect } from "../model/index.js"
import { readNodeId } from "../model/index.js"
import { bottom, clipped, union } from "./layout-rects.js"

export type SafeInsets = { readonly top: number; readonly bottom: number }

export type SafeArea = {
  readonly code: "safe-area"
  readonly node: NodeId
  readonly top: number
  readonly bottom: number
  readonly backdrop: boolean
  readonly room: { readonly top: number; readonly bottom: number }
}

export type Drawn = {
  readonly id: string
  readonly frame: Rect
  readonly words: readonly Rect[]
  readonly painted: readonly Rect[]
  readonly clip: boolean
  readonly mask: boolean
  readonly kids: readonly Drawn[]
}

type Seen = {
  readonly id: string
  readonly frame: Rect
  readonly words: Rect | null
  readonly paints: boolean
  readonly reach: Rect | null
  readonly kids: readonly Seen[]
}

const slack = 1

function within(areas: readonly Rect[], view: Rect): Rect | null {
  return union(areas.map((area) => clipped(area, view)).filter(({ w, h }) => w >= 0 && h >= 0))
}

function seenIn(drawn: readonly Drawn[], view: Rect): readonly Seen[] {
  let masked = view
  return drawn.flatMap(({ id, frame, words, painted, clip, mask, kids: held }) => {
    if (mask) {
      masked = clipped(view, frame)
      return []
    }
    const kids = seenIn(held, clip ? clipped(masked, frame) : masked)
    const own = within(words, masked)
    const paint = within(painted, masked)
    const reach = union([own, paint, ...kids.map((kid) => kid.reach)].filter((area) => area !== null))
    return [{ id, frame, words: own, paints: paint !== null, reach, kids }]
  })
}

export function safeAreas(
  drawn: readonly Drawn[],
  page: { readonly w: number; readonly h: number },
  safe: SafeInsets,
): readonly SafeArea[] {
  const room = { top: safe.top, bottom: page.h - safe.bottom }
  const above = (area: Rect) => area.y < room.top - slack
  const below = (area: Rect) => bottom(area) > room.bottom + slack
  const covered = (area: Rect | null): area is Rect => area !== null && (above(area) || below(area))
  const judge = ({ id, frame, words, paints, reach, kids }: Seen): readonly SafeArea[] => {
    if (!covered(reach)) return []
    const bleeds = frame.y <= slack || bottom(frame) >= page.h - slack
    const behind = bleeds || (above(reach) && below(reach))
    if (behind && !covered(words)) return kids.flatMap(judge)
    const node = readNodeId(id)
    const { y, h } = behind ? words! : reach
    if (node === undefined) return []
    const backdrop = behind && paints
    return [{ code: "safe-area", node, top: Math.floor(y), bottom: Math.ceil(y + h), backdrop, room }]
  }
  return seenIn(drawn, { x: 0, y: 0, w: page.w, h: page.h }).flatMap(judge)
}
