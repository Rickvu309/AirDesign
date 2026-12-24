import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Dot, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { Placed } from "@/daydream/figures/placed"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const laid = [
  { tilt: -5, down: 5 },
  { tilt: 2, down: -4 },
  { tilt: 6, down: 3 },
]

export function BoardTable({ room: { x, y, width, height }, look }: FigureProps<"table">) {
  const centerX = x + width / 2
  const centerY = y + height / 2
  const [halfWidth, halfHeight] = [width * 0.42, height * 0.3]
  const chairs = width > 420 ? 10 : 8
  const card = Math.min(104, halfWidth * 0.53)
  return (
    <>
      {Array.from({ length: chairs }, (_, index) => {
        const angle = ((index + 0.5) / chairs) * Math.PI * 2
        return (
          <Dot
            key={index}
            x={centerX + Math.cos(angle) * (halfWidth + 22)}
            y={centerY + Math.sin(angle) * (halfHeight + 24)}
            r={14}
            fill={index === 2 ? tone.accent : tone.quiet}
            {...move("pop", 420 + index * 45)}
          />
        )
      })}
      <ellipse cx={centerX} cy={centerY} rx={halfWidth} ry={halfHeight} fill={tone.ink} {...move("pop", 380)} />
      {daydreamFigureCopy.table.cards.map((name, index) => {
        const { tilt, down } = laid[index]!
        const loud = index === 1 && look.accent === "color"
        return (
          <Placed
            key={name}
            transform={`translate(${centerX + (index - 1) * (card + 8)} ${centerY + down}) rotate(${tilt})`}
          >
            <g {...move("drop", 780 + index * 120)}>
              <Bar x={-card / 2} y={-25} width={card} height={50} rx={2} fill={loud ? tone.accent : tone.paper} />
              <Words
                y={6}
                size={card > 90 ? 18 : 14}
                weight={700}
                fill={loud ? tone.onAccent : tone.ink}
                anchor="middle"
              >
                {name}
              </Words>
            </g>
          </Placed>
        )
      })}
    </>
  )
}
