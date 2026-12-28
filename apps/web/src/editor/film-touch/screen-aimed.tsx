import type { Placed } from "@/editing/slide-geometry"

export function ScreenAimed({
  corners,
  scale,
}: {
  readonly corners: Placed["corners"] | undefined
  readonly scale: number
}) {
  if (corners === undefined) return null
  return (
    <svg
      data-screen-aimed
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full overflow-visible"
    >
      <polygon
        points={corners.map(({ x, y }) => `${String(x * scale)},${String(y * scale)}`).join(" ")}
        className="fill-ring/15 stroke-ring stroke-3"
        strokeLinejoin="round"
      />
    </svg>
  )
}
