import * as doom from "@airdesign/doom"
import { useId } from "react"
import { ArrowMarker } from "./arrow-marker.js"

type Resolved = doom.Resolved
type Paint = doom.ResolvedPaint
function strokeRef(paint: Paint, id: string): string {
  if (paint.kind === "solid") return paint.color
  if (paint.kind === "gradient") return `url(#${id})`
  return "none"
}

function radialTransform({ center, radius }: Extract<Paint, { kind: "gradient" }>): string | undefined {
  if (center === undefined && radius === undefined) return undefined
  const { x: cx, y: cy } = center ?? doom.gradientMiddle
  const { x: rx, y: ry } = radius ?? doom.gradientMiddle
  return `translate(${String(cx)} ${String(cy)}) scale(${String(rx * 2)} ${String(ry * 2)}) translate(-0.5 -0.5)`
}

function StrokeGradient({ paint, id }: { readonly paint: Paint; readonly id: string }) {
  if (paint.kind !== "gradient") return null
  const stops = doom
    .straightStops(paint.stops)
    .map((stop, at) => <stop key={at} offset={stop.at} stopColor={stop.color} stopOpacity={stop.opacity} />)
  return paint.shape === "radial" ? (
    <radialGradient id={id} gradientTransform={radialTransform(paint)}>
      {stops}
    </radialGradient>
  ) : (
    <linearGradient id={id} gradientTransform={`rotate(${String(paint.angle)} 0.5 0.5)`}>
      {stops}
    </linearGradient>
  )
}

export function NodeStrokes({ node, outline }: { readonly node: Resolved; readonly outline: doom.Outline }) {
  const id = useId().replaceAll(":", "")
  const { stroke } = node
  const { w, h } = node.box
  const geometry = node.geometry
  const paints = node.strokes
  if (stroke === null || paints.length === 0) return null
  const open = geometry?.kind === "line" || geometry?.kind === "path"
  const align = open ? "center" : stroke.align
  const weight = align === "center" ? stroke.weight : stroke.weight * 2
  const dash = doom.strokeDash(stroke)
  const shape = outline.fill ?? outline.stroke[0] ?? ""
  const arrows = geometry?.kind === "line" ? geometry.arrows : (["none", "none"] as const)
  const corners =
    open || stroke.dash === "dot"
      ? ({
          strokeLinecap: arrows.includes("triangle") && stroke.dash !== "dot" ? "butt" : "round",
          strokeLinejoin: "round",
        } as const)
      : {}
  const first = paints[0]
  const lineColor = first?.kind === "solid" ? first.color : "currentColor"
  const sides = stroke.sides
  const markers = {
    ...(arrows[0] === "none" ? {} : { markerStart: `url(#${id}-start)` }),
    ...(arrows[1] === "none" ? {} : { markerEnd: `url(#${id}-end)` }),
  }
  const plate = geometry?.kind === "line" ? geometry.label : undefined
  const rings =
    geometry?.kind === "line" && arrows.some(doom.isCardinality)
      ? doom
          .placeArrowheads(geometry, stroke.weight, (point) => point, true)
          .flatMap(({ ring }) => (ring === undefined ? [] : [ring]))
      : []
  const maskedShaft = plate !== undefined || rings.length > 0
  const reach = stroke.weight * 4
  const labelX = Math.min(0, plate?.x ?? 0)
  const labelY = Math.min(0, plate?.y ?? 0)
  const labelRight = plate === undefined ? 0 : plate.x + plate.w
  const labelBottom = plate === undefined ? 0 : plate.y + plate.h
  const around = {
    x: labelX - reach,
    y: labelY - reach,
    width: Math.max(w, labelRight) - labelX + 2 * reach,
    height: Math.max(h, labelBottom) - labelY + 2 * reach,
  }
  if (sides !== undefined && first?.kind === "solid")
    return (
      <svg width={w} height={h} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {sides.t ? (
          <rect x={0} y={0} width={w} height={sides.t} fill={first.color} fillOpacity={first.opacity} />
        ) : null}
        {sides.b ? (
          <rect x={0} y={h - sides.b} width={w} height={sides.b} fill={first.color} fillOpacity={first.opacity} />
        ) : null}
        {sides.l ? (
          <rect x={0} y={0} width={sides.l} height={h} fill={first.color} fillOpacity={first.opacity} />
        ) : null}
        {sides.r ? (
          <rect x={w - sides.r} y={0} width={sides.r} height={h} fill={first.color} fillOpacity={first.opacity} />
        ) : null}
      </svg>
    )
  return (
    <svg
      width={Math.max(w, 1)}
      height={Math.max(h, 1)}
      data-strokes=""
      style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}
    >
      <defs>
        {paints.map((paint, at) => (
          <StrokeGradient key={at} paint={paint} id={`${id}-${String(at)}`} />
        ))}
        {align === "inside" ? (
          <clipPath id={`${id}-clip`}>
            <path d={shape} />
          </clipPath>
        ) : null}
        {align === "outside" ? (
          <mask
            id={`${id}-mask`}
            maskUnits="userSpaceOnUse"
            x={-stroke.weight * 2}
            y={-stroke.weight * 2}
            width={w + stroke.weight * 4}
            height={h + stroke.weight * 4}
          >
            <rect
              x={-stroke.weight * 2}
              y={-stroke.weight * 2}
              width={w + stroke.weight * 4}
              height={h + stroke.weight * 4}
              fill="white"
            />
            <path d={shape} fill="black" />
          </mask>
        ) : null}
        {!maskedShaft ? null : (
          <mask id={`${id}-label`} maskUnits="userSpaceOnUse" {...around}>
            <rect {...around} fill="white" />
            {plate === undefined ? null : (
              <rect x={plate.x} y={plate.y} width={plate.w} height={plate.h} fill="black" />
            )}
            {rings.map(({ center, radius }, at) => (
              <circle key={at} cx={center.x} cy={center.y} r={radius} fill="black" />
            ))}
          </mask>
        )}
        {arrows[0] === "none" ? null : (
          <ArrowMarker id={`${id}-start`} kind={arrows[0]} color={lineColor} weight={stroke.weight} />
        )}
        {arrows[1] === "none" ? null : (
          <ArrowMarker id={`${id}-end`} kind={arrows[1]} color={lineColor} weight={stroke.weight} />
        )}
      </defs>
      <g
        {...(maskedShaft
          ? { mask: `url(#${id}-label)` }
          : align === "inside"
            ? { clipPath: `url(#${id}-clip)` }
            : align === "outside"
              ? { mask: `url(#${id}-mask)` }
              : {})}
      >
        {paints.flatMap((paint, at) =>
          outline.stroke.map((d, index) => (
            <path
              key={`${String(at)}-${String(index)}`}
              d={d}
              fill="none"
              stroke={strokeRef(paint, `${id}-${String(at)}`)}
              strokeOpacity={paint.opacity === 1 ? undefined : paint.opacity}
              strokeWidth={weight}
              strokeDasharray={dash.length === 0 ? undefined : dash.join(" ")}
              {...corners}
              {...(maskedShaft ? {} : markers)}
            />
          )),
        )}
      </g>
      {!maskedShaft
        ? null
        : outline.stroke.map((d, index) => <path key={index} d={d} fill="none" stroke="none" {...markers} />)}
    </svg>
  )
}
