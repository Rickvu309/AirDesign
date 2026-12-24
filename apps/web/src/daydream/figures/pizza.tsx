import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { arc, Dot, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { parts } = daydreamFigureCopy.pizza
const cuts = [
  [0, 0.42],
  [0.42, 0.75],
  [0.75, 1],
] as const
const tomato = "var(--dream-tomato)"
const profit = 2
const toppings = [
  [0.5, 0.3],
  [0.22, 0.5],
  [0.76, 0.52],
  [0.12, 0.76],
  [0.38, 0.74],
  [0.62, 0.77],
  [0.88, 0.74],
] as const

export function Pizza({ room: { x, y, width, height } }: FigureProps<"pizza">) {
  const wide = width > 420
  const radius = wide ? height / 2 - 10 : Math.min(width / 2, (height - 62) / 2) - 8
  const centerX = wide ? x + radius + 8 : x + width / 2
  const centerY = wide ? y + height / 2 : y + radius + 14
  const wedge = (from: number, to: number, reach: number): string =>
    `M${centerX} ${centerY}L${arc(centerX, centerY, reach, from, to).slice(1)}z`
  return parts.map((name, index) => {
    const [from, to] = cuts[index]!
    const middle = (from + to) * Math.PI
    const pulled = index === profit ? 16 : 3
    const label = wide
      ? { x: x + radius * 2 + 74, y: y + height * (0.28 + index * 0.27) }
      : { x: x + (width * (index + 0.5)) / 3, y: y + height - 22 }
    return (
      <g key={name}>
        <g transform={`translate(${pulled * Math.sin(middle)} ${-pulled * Math.cos(middle)})`}>
          <g {...move("pop", 420 + index * 160)}>
            <path d={wedge(from, to, radius)} fill="var(--dream-crust)" />
            <path d={wedge(from, to, radius * 0.88)} fill="var(--dream-cheese)" />
            {toppings.map(([across, out], topping) => {
              const angle = (from + (to - from) * across) * Math.PI * 2
              const reach = radius * out
              return (
                <Dot
                  key={topping}
                  x={centerX + reach * Math.sin(angle)}
                  y={centerY - reach * Math.cos(angle)}
                  r={index === 1 ? 5 : radius * 0.075}
                  fill={index === 1 ? "var(--dream-basil)" : tomato}
                />
              )
            })}
          </g>
        </g>
        <g {...move("rise", 800 + index * 110)}>
          <Words
            {...label}
            size={wide ? 38 : 30}
            weight={700}
            fill={index === profit ? tone.accent : tone.ink}
            anchor={wide ? "start" : "middle"}
          >
            {`${String(Math.round((to - from) * 100))}%`}
          </Words>
          <Words
            x={wide ? label.x + 104 : label.x}
            y={wide ? label.y - 2 : label.y + 20}
            size={wide ? 21 : 16}
            fill={tone.ink}
            anchor={wide ? "start" : "middle"}
          >
            {name}
          </Words>
        </g>
      </g>
    )
  })
}
