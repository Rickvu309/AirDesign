import type * as doom from "@airdesign/doom"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import { ancestorsOf, type SlideGeometry } from "@/editing/slide-geometry"
import type { PictureSpot } from "./film-spots"

const gap = 2
const least = 580
const inset = 6

export function FilmParents({
  name,
  geometry,
  ids,
  spot,
  onHover,
  onPick,
  onAsk,
  children,
}: {
  readonly name: (id: doom.NodeId) => string
  readonly geometry: SlideGeometry
  readonly ids: readonly doom.NodeId[]
  readonly spot: PictureSpot
  readonly onHover: (id: doom.NodeId | null) => void
  readonly onPick: (id: doom.NodeId) => void
  readonly onAsk: (() => void) | null
  readonly children?: ReactNode
}) {
  const wide = Math.max(least, spot.width)
  const [id, ...others] = ids
  const parents = id === undefined || others.length > 0 ? [] : ancestorsOf(geometry, id).slice(0, -1).toReversed()
  return (
    <div
      className="absolute flex h-6 max-w-full items-center text-[length:var(--type-caption)] whitespace-nowrap text-quiet"
      style={{
        left: `max(0px, min(${String(spot.left - inset)}px, 100% - ${String(wide)}px))`,
        top: spot.top + spot.height + gap,
        width: wide,
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerMove={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {parents.length === 0 ? null : (
        <nav
          data-film-parents
          aria-label={filmCopy.touch.parents}
          className="flex min-w-0 items-center overflow-hidden"
        >
          {parents.map((each) => (
            <Button
              key={each.id}
              type="button"
              variant="muted"
              size="panel-caption"
              onPointerEnter={() => onHover(each.id)}
              onPointerLeave={() => onHover(null)}
              onClick={() => {
                onHover(null)
                onPick(each.id)
              }}
            >
              <span aria-hidden="true" className="mr-1">
                ‹
              </span>
              {name(each.id)}
            </Button>
          ))}
        </nav>
      )}
      {children}
      {id === undefined || onAsk === null ? null : (
        <Button type="button" variant="muted" size="panel-caption" onClick={onAsk}>
          {filmCopy.touch.ask}
        </Button>
      )}
    </div>
  )
}
