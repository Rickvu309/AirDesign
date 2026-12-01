import { arrowhead, type Arrowhead } from "@airdesign/doom"

export function ArrowMarker(props: {
  readonly id: string
  readonly kind: Arrowhead
  readonly color: string
  readonly weight: number
}) {
  const { id, kind, color, weight } = props
  const head = arrowhead(kind, weight)
  return (
    <marker
      id={id}
      markerWidth={head.length}
      markerHeight={head.width}
      refX={head.ref.x}
      refY={head.ref.y}
      orient="auto-start-reverse"
      markerUnits="userSpaceOnUse"
      overflow="visible"
    >
      {head.kind === "circle" ? (
        <circle cx={head.center.x} cy={head.center.y} r={head.radius} fill={color} />
      ) : (
        <path
          d={`M${head.points.map(({ x, y }) => `${String(x)} ${String(y)}`).join("L")}${head.kind === "triangle" ? "Z" : ""}`}
          fill={head.kind === "triangle" ? color : "none"}
          stroke={color}
          strokeWidth={head.stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </marker>
  )
}
