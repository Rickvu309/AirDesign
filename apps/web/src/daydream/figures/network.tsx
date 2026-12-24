import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Dot, DrawnLine, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { nodes } = daydreamFigureCopy.network

export function Network({ room: { x, y, width, height } }: FigureProps<"network">) {
  const centerX = x + width / 2
  const centerY = y + height / 2
  const reach = width > 420 ? 0.46 : 0.42
  const places = nodes.map((_, index) => {
    const angle = (index / nodes.length) * Math.PI * 2 + 0.35
    return [
      centerX + Math.cos(angle) * width * (reach - (index % 2) * 0.07),
      centerY + Math.sin(angle) * height * (0.46 - ((index + 1) % 2) * 0.06),
    ] as const
  })
  return (
    <>
      {places.map(([nodeX, nodeY], index) => {
        const [nextX, nextY] = places[(index + 1 + (index % 2)) % places.length]!
        const main = index % 3 === 0
        return (
          <g key={index}>
            <DrawnLine
              d={`M${nodeX} ${nodeY}L${nextX} ${nextY}`}
              color={tone.faint}
              width={1.5}
              at={620 + index * 40}
            />
            <DrawnLine
              d={`M${nodeX} ${nodeY}Q${(nodeX + centerX) / 2 + 14} ${(nodeY + centerY) / 2 - 14} ${centerX} ${centerY}`}
              color={main ? tone.accent : tone.quiet}
              width={main ? 3.5 : 2}
              at={480 + index * 50}
            />
          </g>
        )
      })}
      {nodes.map((node, index) => {
        const [nodeX, nodeY] = places[index]!
        const main = index % 3 === 0
        const pill = node.length * 8 + 20
        return (
          <g key={node} {...move("pop", 400 + index * 60)}>
            <Bar
              x={nodeX - pill / 2}
              y={nodeY - 14}
              width={pill}
              height={28}
              rx={14}
              fill={main ? tone.accent : tone.paper}
              stroke={main ? tone.accent : tone.quiet}
              strokeWidth={1.5}
            />
            <Words
              x={nodeX}
              y={nodeY + 5}
              size={14}
              weight={600}
              fill={main ? tone.onAccent : tone.ink}
              anchor="middle"
            >
              {node}
            </Words>
          </g>
        )
      })}
      <Dot x={centerX} y={centerY} r={30} fill={tone.ink} {...move("pop", 900)} />
      <g transform={`translate(${centerX} ${centerY})`}>
        <path d="M0-17Q2-2 17 0 2 2 0 17-2 2-17 0-2-2 0-17z" fill={tone.paper} {...move("pop", 1020)} />
      </g>
    </>
  )
}
