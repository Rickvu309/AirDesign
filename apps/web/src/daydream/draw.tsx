import type { SVGProps } from "react"
import { move } from "@/daydream/moves"

type PathProps = Omit<SVGProps<SVGPathElement>, "d" | "stroke" | "width">

const near = (value: number): number => Math.round(value * 10) / 10

export function Words({
  size,
  anchor = "start",
  weight = 500,
  ...rest
}: Omit<SVGProps<SVGTextElement>, "fontSize" | "textAnchor" | "fontWeight"> & {
  size: number
  anchor?: "start" | "middle" | "end"
  weight?: number
}) {
  return <text fontSize={size} textAnchor={anchor} fontWeight={weight} {...rest} />
}

export function Bar({
  x,
  y,
  width,
  height,
  ...rest
}: Omit<SVGProps<SVGRectElement>, "x" | "y" | "width" | "height"> & {
  x: number
  y: number
  width: number
  height: number
}) {
  return <rect x={near(x)} y={near(y)} width={near(Math.max(0, width))} height={near(Math.max(0, height))} {...rest} />
}

export function Dot({ x, y, r, ...rest }: Omit<SVGProps<SVGCircleElement>, "cx" | "cy" | "r"> & Dotted) {
  return <circle cx={near(x)} cy={near(y)} r={near(r)} {...rest} />
}
type Dotted = { x: number; y: number; r: number }

export function Line({ d, color, width = 2, ...rest }: PathProps & { d: string; color: string; width?: number }) {
  return (
    <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" {...rest} />
  )
}

export function DrawnLine({ at, ...rest }: Parameters<typeof Line>[0] & { at: number }) {
  return <Line pathLength={1} strokeDasharray="1 2" {...move("draw", at)} {...rest} />
}

const onCircle = (x: number, y: number, r: number, part: number): string =>
  `${(x + r * Math.sin(part * Math.PI * 2)).toFixed(2)} ${(y - r * Math.cos(part * Math.PI * 2)).toFixed(2)}`

export const arc = (x: number, y: number, r: number, from: number, to: number): string =>
  `M${onCircle(x, y, r, from)}A${String(r)} ${String(r)} 0 ${to - from > 0.5 ? "1" : "0"} 1 ${onCircle(x, y, r, to)}`

export const ring = (x: number, y: number, r: number): string => arc(x, y, r, 0, 0.9999)

export const smooth = (points: readonly (readonly [number, number])[]): string =>
  points
    .map(([x, y], index) => {
      const before = points[index - 1]
      if (before === undefined) return `M${near(x)} ${near(y)}`
      const middle = near((before[0] + x) / 2)
      return `C${middle} ${near(before[1])} ${middle} ${near(y)} ${near(x)} ${near(y)}`
    })
    .join("")
