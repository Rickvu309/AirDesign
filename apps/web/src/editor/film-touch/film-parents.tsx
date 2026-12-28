import type * as doom from "@airdesign/doom"
import { Fragment, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import { ancestorsOf, type SlideGeometry } from "@/editing/slide-geometry"
import type { PictureSpot } from "./film-spots"

const gap = 2
const least = 580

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
  return (
    <div
      className="absolute flex h-6 max-w-full -translate-x-1/2 items-center text-[length:var(--type-caption)] whitespace-nowrap text-quiet"
      style={{ left: spot.left + spot.width / 2, top: spot.top + spot.height + gap, width: wide }}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerMove={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {id === undefined ? null : others.length > 0 ? (
        <span className="truncate px-2">{filmCopy.touch.asked(name(id), others.length)}</span>
      ) : (
        <nav
          data-film-parents
          aria-label={filmCopy.touch.parents}
          className="flex min-w-0 items-center overflow-hidden"
        >
          {ancestorsOf(geometry, id).map((each, at) => (
            <Fragment key={each.id}>
              {at === 0 ? null : <span aria-hidden="true">›</span>}
              <Button
                type="button"
                variant="muted"
                size="panel-caption"
                aria-current={each.id === id ? "true" : undefined}
                onPointerEnter={() => onHover(each.id === id ? null : each.id)}
                onPointerLeave={() => onHover(null)}
                onClick={() => {
                  onHover(null)
                  onPick(each.id)
                }}
              >
                {name(each.id)}
              </Button>
            </Fragment>
          ))}
        </nav>
      )}
      {children}
      {id === undefined || onAsk === null ? null : (
        <Button type="button" variant="muted" size="panel-caption" className="ml-auto" onClick={onAsk}>
          {filmCopy.touch.ask}
        </Button>
      )}
    </div>
  )
}
