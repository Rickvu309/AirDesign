import { useId } from "react"
import * as doom from "@airdesign/doom"
import type { Guide } from "./snapping"
import type { Rect } from "../deck-session/index"
import type { Flight } from "./canvas-carry"
import { CoverGuide } from "./cover-guide"
import { CanvasHandles } from "./canvas-handles"
import { TurnGrip, turnSpot } from "./turn-grip"
import { CropHandles, type CropTarget } from "./crop-handles"
import { LineHandles } from "./line-handles"
import { attachedEnds, lineEnds, type Aim } from "./line-end-drag"
import { framed } from "./selection-frame"
import { chromeScale, ScreenSized, screenLine } from "./screen-sized"
import { apply, aroundPlaced, type Placed, type Point, type SlideGeometry } from "@/editing/slide-geometry"

export type Preview = {
  readonly kind: "move" | "transform" | "draw" | "end" | "crop"
  readonly writes: readonly doom.Write[]
  readonly guides: readonly Guide[]
  readonly label: string | null
  readonly aim?: Aim | null
}

const edge = "var(--primary-strong)"
const alert = "var(--limit)"

function polygon(placed: Placed, scale: number): string {
  return placed.corners.map((corner) => `${String(corner.x * scale)},${String(corner.y * scale)}`).join(" ")
}

function GuideMarks({ guide, scale }: { readonly guide: Guide; readonly scale: number }) {
  if (guide.kind === "snap") {
    const vertical = guide.axis === "x"
    const line = vertical
      ? { x1: guide.at * scale, x2: guide.at * scale, y1: guide.from * scale, y2: guide.to * scale }
      : { y1: guide.at * scale, y2: guide.at * scale, x1: guide.from * scale, x2: guide.to * scale }
    return (
      <g stroke={alert} style={screenLine(1)}>
        <line {...line} />
        {guide.marks.map((mark) => {
          const at: Point = vertical ? { x: guide.at, y: mark } : { x: mark, y: guide.at }
          return (
            <ScreenSized key={mark} at={{ x: at.x * scale, y: at.y * scale }}>
              <path d="M-3,-3L3,3M-3,3L3,-3" strokeWidth={1} />
            </ScreenSized>
          )
        })}
      </g>
    )
  }
  const vertical = guide.axis === "y"
  const line = vertical
    ? { x1: guide.across * scale, x2: guide.across * scale, y1: guide.from * scale, y2: guide.to * scale }
    : { y1: guide.across * scale, y2: guide.across * scale, x1: guide.from * scale, x2: guide.to * scale }
  return (
    <g stroke={alert} style={screenLine(1)}>
      <line {...line} />
    </g>
  )
}

function shift(by: Point, scale: number): string {
  return `translate(${String(by.x * scale)} ${String(by.y * scale)})`
}

function routeOf(placed: Placed, scale: number): string | null {
  const geometry = placed.node.geometry
  if (geometry?.kind !== "line") return null
  const points = geometry.points.map((point) => apply(placed.matrix, point))
  const segments = doom.routeSegments(points, geometry.route === "curve", placed.node.radius[0])
  if (segments.length === 0) return null
  const spot = (point: Point) => `${String(point.x * scale)} ${String(point.y * scale)}`
  return segments
    .map((segment) =>
      segment.kind === "cubic"
        ? `C${spot(segment.c1)} ${spot(segment.c2)} ${spot(segment.to)}`
        : `${segment.kind === "move" ? "M" : "L"}${spot(segment.to)}`,
    )
    .join("")
}

function Outline({
  placed,
  scale,
  ...marks
}: {
  readonly placed: Placed
  readonly scale: number
  readonly "data-hover-outline"?: string
  readonly "data-selection-outline"?: string
}) {
  const route = routeOf(placed, scale)
  const id = useId()
  const plate = placed.node.geometry?.kind === "line" ? placed.node.geometry.label : undefined
  if (route === null)
    return <polygon {...marks} points={polygon(placed, scale)} fill="none" stroke={edge} style={screenLine(1)} />
  if (plate === undefined) return <path {...marks} d={route} fill="none" stroke={edge} style={screenLine(1)} />
  const corners = [
    { x: plate.x, y: plate.y },
    { x: plate.x + plate.w, y: plate.y },
    { x: plate.x + plate.w, y: plate.y + plate.h },
    { x: plate.x, y: plate.y + plate.h },
  ].map((corner) => apply(placed.matrix, corner))
  const under = corners.map((corner) => `${String(corner.x * scale)},${String(corner.y * scale)}`).join(" ")
  return (
    <>
      <mask id={id} maskUnits="userSpaceOnUse" x="-100000" y="-100000" width="200000" height="200000">
        <rect x="-100000" y="-100000" width="200000" height="200000" fill="white" />
        <polygon points={under} fill="black" />
      </mask>
      <path {...marks} d={route} fill="none" stroke={edge} style={screenLine(1)} mask={`url(#${id})`} />
    </>
  )
}

export function CanvasOverlay(props: {
  readonly view: doom.Doom
  readonly preview: Preview | null
  readonly flight: Flight | null
  readonly geometry: SlideGeometry
  readonly selected: readonly doom.NodeId[]
  readonly hovered: doom.NodeId | null
  readonly marquee: Rect | null
  readonly drawingText: boolean
  readonly covers: boolean
  readonly editing: boolean
  readonly crop: CropTarget | null
  readonly cropUrl: string | undefined
  readonly scale: number
  readonly size: { readonly w: number; readonly h: number }
  readonly finger: boolean
  readonly sizes?: "always" | "pulled"
}) {
  const { view, preview, geometry, selected, hovered, marquee, scale, size } = props
  const { flight, sizes = "always" } = props
  const guides = flight?.guides ?? preview?.guides ?? []
  const carried = flight === null ? undefined : shift(flight.by, scale)
  const landing = flight === null ? undefined : shift(flight.offset, scale)
  const frame =
    preview?.kind === "move" || preview?.kind === "draw" || props.editing || props.crop !== null
      ? null
      : framed(geometry, selected, view)
  const chosen = selected.flatMap((id) => geometry.byId.get(id) ?? [])
  const [lone] = chosen
  const ends =
    chosen.length === 1 && lone !== undefined && preview?.kind !== "move" && !props.editing ? lineEnds(lone) : null
  const cropped = props.crop === null ? undefined : geometry.byId.get(props.crop.node)
  const turn = frame === null ? null : turnSpot(view, geometry, selected)
  const all = aroundPlaced(chosen)
  const drawn = preview?.kind === "draw" ? preview.writes.flatMap(({ node }) => geometry.byId.get(node) ?? []) : []
  const textBox = props.drawingText ? marquee : null
  const hover = hovered === null || selected.includes(hovered) ? undefined : geometry.byId.get(hovered)
  return (
    <svg
      data-canvas-overlay=""
      width={size.w * scale}
      height={size.h * scale}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        overflow: "visible",
        pointerEvents: "none",
        ["--chrome-scale" as string]: chromeScale(scale),
      }}
    >
      {props.covers ? (
        <CoverGuide
          view={view}
          layers={[...[...chosen, ...drawn].map(({ bounds }) => bounds), ...(textBox === null ? [] : [textBox])]}
          changing={preview !== null || textBox !== null}
          scale={scale}
        />
      ) : null}
      {hover === undefined ? null : <Outline placed={hover} scale={scale} data-hover-outline="" />}
      <g transform={carried}>
        {chosen.map((placed) => (
          <Outline key={placed.id} placed={placed} scale={scale} data-selection-outline={placed.id} />
        ))}
        {chosen.length > 1 && all !== null ? (
          <rect
            data-selection-frame=""
            x={all.left * scale}
            y={all.top * scale}
            width={(all.right - all.left) * scale}
            height={(all.bottom - all.top) * scale}
            fill="none"
            stroke={edge}
            style={screenLine(1)}
          />
        ) : null}
      </g>
      {frame === null ? null : (
        <CanvasHandles
          frame={frame}
          scale={scale}
          finger={props.finger}
          label={
            preview?.label ??
            (sizes === "pulled" && preview === null
              ? null
              : `${String(Math.round(frame.w))} × ${String(Math.round(frame.h))}`)
          }
        />
      )}
      {turn === null ? null : <TurnGrip at={turn} scale={scale} large={props.finger} />}
      {props.crop === null || cropped === undefined ? null : (
        <CropHandles placed={cropped} view={view} target={props.crop} url={props.cropUrl} scale={scale} />
      )}
      {ends === null ? null : (
        <LineHandles ends={ends} attached={attachedEnds(view, lone?.id)} aim={preview?.aim ?? null} scale={scale} />
      )}
      <g transform={landing}>
        {guides.map((guide, at) => (
          <GuideMarks key={at} guide={guide} scale={scale} />
        ))}
      </g>
      {marquee === null ? null : (
        <rect
          data-marquee=""
          x={marquee.left * scale}
          y={marquee.top * scale}
          width={(marquee.right - marquee.left) * scale}
          height={(marquee.bottom - marquee.top) * scale}
          fill="var(--primary-15)"
          stroke={edge}
          style={screenLine(1)}
        />
      )}
    </svg>
  )
}
