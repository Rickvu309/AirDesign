import * as doom from "@airdesign/doom"
import { SlidePaint, useDoomSlide } from "@airdesign/render"
import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from "react"
import { hitChain } from "@/editing/hit-test"
import { geometryOf, type Placed } from "@/editing/slide-geometry"
import { useHeldFigures } from "@/editing/use-held-figures"
import { cn } from "@/lib/class-names"

export const phoneSpace = "pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"

export type Room = { readonly width: number; readonly height: number }

export function useRoom(layout: string): [RefObject<HTMLElement | null>, Room | null] {
  const stage = useRef<HTMLElement>(null)
  const [room, setRoom] = useState<Room | null>(null)
  useLayoutEffect(() => {
    const element = stage.current
    if (element === null) return
    const measure = () => setRoom({ width: element.clientWidth, height: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [layout])
  return [stage, room]
}

export function fitWidth(
  room: Room,
  size: { readonly w: number; readonly h: number },
  across = 0,
  down = across,
): number {
  const width = Math.max(0, room.width - across)
  const height = Math.max(0, room.height - down)
  return Math.floor(Math.min(width, (height * size.w) / size.h))
}

export function stepOf(key: string, at: number, count: number): number | null {
  if (key === "ArrowLeft") return Math.max(0, at - 1)
  if (key === "ArrowRight") return Math.min(count - 1, at + 1)
  if (key === "Home") return 0
  if (key === "End") return count - 1
  return null
}

function Outline({
  placed,
  scale,
  width,
  ...marks
}: {
  readonly placed: Placed
  readonly scale: number
  readonly width: number
  readonly "data-view-hover"?: string
  readonly "data-view-selected"?: string
}) {
  const points = placed.corners.map((corner) => `${String(corner.x * scale)},${String(corner.y * scale)}`).join(" ")
  return <polygon {...marks} points={points} fill="none" stroke="var(--primary-strong)" strokeWidth={width} />
}

function nextPick(picked: readonly doom.NodeId[], layer: doom.NodeId | null, adding: boolean): readonly doom.NodeId[] {
  if (!adding) return layer === null ? [] : [layer]
  if (layer === null) return picked
  return picked.includes(layer) ? picked.filter((each) => each !== layer) : [...picked, layer]
}

export function ViewSlide({
  view,
  slide,
  width,
  assetUrl,
  picked,
  onPick,
  pickFrom = ([outermost]) => outermost ?? null,
  className,
}: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly width: number
  readonly assetUrl: (name: string) => string | undefined
  readonly picked: readonly doom.NodeId[]
  readonly onPick: ((layers: readonly doom.NodeId[]) => void) | undefined
  readonly pickFrom?: (chain: readonly doom.NodeId[]) => doom.NodeId | null
  readonly className?: string | false
}) {
  const painted = useDoomSlide(view, slide)
  const paintUrl = useHeldFigures(view, assetUrl)
  const { size } = doom.deckOf(view)
  const geometry = useMemo(() => geometryOf(painted.nodes ?? []), [painted.nodes])
  const [hovered, setHovered] = useState<doom.NodeId | null>(null)
  const scale = width / size.w
  const layerAt = (event: PointerEvent<HTMLElement> | MouseEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const at = { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale }
    const chain = hitChain(geometry.roots, at, 4.5 / scale, (id) => doom.lockedIn(view, id)) ?? []
    return pickFrom(chain.map((placed) => placed.id))
  }
  const chosen = picked.flatMap((id) => geometry.byId.get(id) ?? [])
  const hover = hovered === null || picked.includes(hovered) ? undefined : geometry.byId.get(hovered)
  return (
    <div
      className={cn("relative overflow-hidden bg-white", onPick !== undefined && "select-none", className)}
      style={{ width, height: Math.round((width * size.h) / size.w) }}
      data-view-slide={slide}
      data-fonts-pending={painted.ready && painted.fontsReady ? undefined : ""}
      {...(onPick === undefined
        ? {}
        : {
            onClick: (event: MouseEvent<HTMLElement>) => onPick(nextPick(picked, layerAt(event), event.shiftKey)),
            onPointerMove: (event: PointerEvent<HTMLElement>) => setHovered(layerAt(event)),
            onPointerLeave: () => setHovered(null),
          })}
    >
      <SlidePaint
        nodes={painted.nodes ?? []}
        background={painted.background}
        size={size}
        width={width}
        assetUrl={paintUrl}
        iconsReady={painted.ready}
      />
      <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
        {hover === undefined ? null : <Outline placed={hover} scale={scale} width={1} data-view-hover="" />}
        {chosen.map((placed) => (
          <Outline key={placed.id} placed={placed} scale={scale} width={2} data-view-selected={placed.id} />
        ))}
      </svg>
    </div>
  )
}
