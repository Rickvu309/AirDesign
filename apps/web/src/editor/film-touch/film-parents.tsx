import type * as doom from "@airdesign/doom"
import { Fragment } from "react"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import { ancestorsOf, type SlideGeometry } from "@/editing/slide-geometry"
import type { PictureSpot } from "./film-spots"
import { thingName } from "./thing-name"

const gap = 2

export function FilmParents({
  view,
  geometry,
  id,
  spot,
  onHover,
  onPick,
}: {
  readonly view: doom.Doom
  readonly geometry: SlideGeometry
  readonly id: doom.NodeId
  readonly spot: PictureSpot
  readonly onHover: (id: doom.NodeId | null) => void
  readonly onPick: (id: doom.NodeId) => void
}) {
  return (
    <nav
      data-film-parents
      aria-label={filmCopy.touch.parents}
      className="absolute flex h-6 max-w-full items-center overflow-hidden text-[length:var(--type-caption)] whitespace-nowrap text-quiet"
      style={{ left: spot.left, top: spot.top + spot.height + gap, width: spot.width }}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerMove={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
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
            {thingName(view, each.id)}
          </Button>
        </Fragment>
      ))}
    </nav>
  )
}
