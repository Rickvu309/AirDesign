import { Bar } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const pattern = [" ### ### ", "#########", "#########", " ####### ", "  #####  ", "   ###   ", "    #    "]

export function Heart({ room: { x, y, width, height }, random }: FigureProps<"heart">) {
  const size = Math.min(width / 9, height / 7)
  const left = x + (width - size * 9) / 2
  const top = y + (height - size * 7) / 2
  return pattern.map((row, line) => (
    <g key={line} {...move("drop", 400 + (6 - line) * 90)}>
      {[...row].map(
        (mark, index) =>
          mark === "#" && (
            <Bar
              key={index}
              x={left + index * size + 2}
              y={top + line * size + 2}
              width={size - 4}
              height={size - 4}
              rx={2}
              fill={random() > 0.82 ? tone.second : tone.accent}
            />
          ),
      )}
    </g>
  ))
}
