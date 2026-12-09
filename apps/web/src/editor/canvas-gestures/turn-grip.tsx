import * as doom from "@airdesign/doom"
import { Rotate3d } from "lucide-react"
import { useEffect } from "react"
import { figureAbove, loadFigures } from "@/editing/figure-turn"
import type { Point, SlideGeometry } from "@/editing/slide-geometry"
import { ScreenSized } from "./screen-sized"

const radius = 14
const finger = 22
const icon = 16

export function turnSpot(view: doom.Doom, geometry: SlideGeometry, selected: readonly doom.NodeId[]): Point | null {
  const [only] = selected
  if (selected.length !== 1 || only === undefined || figureAbove(view, only) !== only) return null
  const drawing = doom.descendantsOf(view, only).find((node) => doom.propOf(node, "name") === "Figure")
  const placed = drawing === undefined ? undefined : geometry.byId.get(drawing.id)
  if (placed === undefined) return null
  const sum = placed.corners.reduce((at, corner) => ({ x: at.x + corner.x, y: at.y + corner.y }), { x: 0, y: 0 })
  return { x: sum.x / placed.corners.length, y: sum.y / placed.corners.length }
}

export function TurnGrip({
  at,
  scale,
  large,
}: {
  readonly at: Point
  readonly scale: number
  readonly large: boolean
}) {
  useEffect(() => {
    void loadFigures()
  }, [])
  return (
    <ScreenSized at={{ x: at.x * scale, y: at.y * scale }}>
      <g data-turn-grip="">
        <circle
          data-grip="turn"
          r={large ? finger : radius}
          fill="var(--background)"
          stroke="var(--primary-strong)"
          strokeWidth={1.5}
          style={{ pointerEvents: "all", cursor: "grab", touchAction: "none" }}
        />
        <Rotate3d
          x={-icon / 2}
          y={-icon / 2}
          size={icon}
          strokeWidth={2}
          color="var(--primary-strong)"
          pointerEvents="none"
        />
      </g>
    </ScreenSized>
  )
}
