import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { DrawnLine, Line, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { Placed } from "@/daydream/figures/placed"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { stages } = daydreamFigureCopy.sprout
const plants = [
  { share: 0.16, leaves: 1 },
  { share: 0.42, leaves: 2 },
  { share: 0.62, leaves: 3 },
  { share: 0.86, leaves: 5 },
]

export function Sprout({ room: { x, y, width, height } }: FigureProps<"sprout">) {
  const soil = y + height - 28
  const step = width / plants.length
  return (
    <>
      <Line d={`M${x} ${soil}H${x + width}`} color={tone.ink} width={3} {...move("wide", 360)} />
      {plants.map(({ share, leaves }, index) => {
        const [name, sum] = stages[index]!
        const last = index === plants.length - 1
        const tall = (height - 52) * share
        const stem = x + step * (index + 0.5)
        const leaf = 10 + 17 * share
        const start = 440 + index * 170
        return (
          <g key={name}>
            <DrawnLine
              d={`M${stem} ${soil}Q${stem - 8} ${soil - tall / 2} ${stem} ${soil - tall + 4}`}
              color={last ? tone.accent : tone.ink}
              width={3 + 4 * share}
              at={start}
            />
            {Array.from({ length: leaves }, (_, each) => (
              <Placed
                key={each}
                transform={`translate(${stem - 2} ${soil - ((tall - 4) * (each + 1)) / leaves}) scale(${each % 2 === 0 ? leaf : -leaf} ${leaf})`}
              >
                <path
                  d="M0 0q.4-1.1 1.9-.7-.4 1.2-1.9.7z"
                  fill={last ? tone.accent : tone.quiet}
                  {...move("pop", start + 260 + each * 80)}
                />
              </Placed>
            ))}
            <g {...move("rise", start + 200)}>
              <Words x={stem} y={soil + 22} size={15} fill={tone.quiet} anchor="middle">
                {name}
              </Words>
              <Words
                x={stem}
                y={soil - tall - 9 - leaf * 0.8}
                size={last ? 24 : 17}
                weight={700}
                fill={tone.ink}
                anchor="middle"
              >
                {sum}
              </Words>
            </g>
          </g>
        )
      })}
    </>
  )
}
