import { cn } from "@/lib/class-names"
import { chestRise, iconHands, starPath } from "./shape"

const mitt = "M-.33 0H.8"
const thumb = "M-.56-.47.32-2"
const smallest = 24
const middle = 12
const hips = 10.2

function RoundHands() {
  return <path d="M20.3 7.1v-.8M3.7 13.6v-.1" strokeWidth="3.6" />
}

function Mitts() {
  return iconHands.map(({ x, y, angle }) => (
    <g key={x} transform={`translate(${middle + x} ${hips - chestRise + y}) rotate(${(angle * 180) / Math.PI})`}>
      <path d={mitt} strokeWidth="3.1" />
      <path d={thumb} strokeWidth="1.46" />
    </g>
  ))
}

export function AiraIcon({
  size,
  className,
  oneColour = false,
}: {
  size: number
  className?: string
  oneColour?: boolean
}) {
  const small = size <= smallest
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <path
        d={small ? "M5.6 21.4 9.6 12.6M18.4 21.4 14.4 12.6" : "M4.5 20.5 9.4 10.2M19.5 20.5 14.6 10.2"}
        strokeWidth={small ? 2.3 : 2}
      />
      <path
        d={starPath}
        fill="currentColor"
        stroke="none"
        transform={small ? "translate(12 6.1) scale(1.16)" : "translate(12 5.6)"}
      />
      <g className={oneColour ? undefined : "text-aira-hands"} stroke="currentColor">
        {small ? <RoundHands /> : <Mitts />}
      </g>
    </svg>
  )
}
