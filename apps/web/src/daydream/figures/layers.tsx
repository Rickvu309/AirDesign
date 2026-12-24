import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Line, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { names } = daydreamFigureCopy.layers
const fills = [tone.accent, tone.second, tone.faint]
const thick = 12

export function Layers({ room: { x, y, width, height } }: FigureProps<"layers">) {
  const named = width > 420
  const across = (named ? width * 0.55 : width) / 2
  const down = across * (named ? 0.34 : 0.42)
  const center = x + across
  const step = (height - down * 2 - 14) / (names.length - 1)
  return names
    .map((name, index) => {
      const middle = y + down + index * step
      const edge = center + across
      const side = `M${center - across} ${middle}v${thick}L${center} ${middle + down + thick}L${edge} ${middle + thick}v${-thick}z`
      const at = 420 + (names.length - 1 - index) * 150
      return (
        <g key={name}>
          <g {...move("drop", at)}>
            <path d={side} fill={fills[index]} />
            <path d={side} fill="var(--dream-shade)" />
            <path
              d={`M${center} ${middle - down}L${edge} ${middle}L${center} ${middle + down}L${center - across} ${middle}z`}
              fill={fills[index]}
            />
            {index === 0 && (
              <>
                <path
                  d={`M${center - across * 0.62} ${middle}l${across * 0.3} ${-down * 0.3}l${across * 0.62} ${down * 0.62}l${-across * 0.3} ${down * 0.3}z`}
                  fill={tone.onAccent}
                />
                <Line
                  d={`M${center - across * 0.16} ${middle - down * 0.46}l${across * 0.5} ${down * 0.5}M${center} ${middle - down * 0.62}l${across * 0.34} ${down * 0.34}`}
                  color={tone.onAccent}
                  width={4}
                />
              </>
            )}
          </g>
          {named && (
            <g {...move("side", at + 380)}>
              <Line d={`M${edge + 6} ${middle}h28`} color={tone.ink} width={1.5} />
              <Words x={edge + 44} y={middle + 6} size={18} weight={index === 0 ? 700 : 500} fill={tone.ink}>
                {name}
              </Words>
            </g>
          )}
        </g>
      )
    })
    .toReversed()
}
