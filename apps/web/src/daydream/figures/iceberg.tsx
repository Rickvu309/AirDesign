import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, DrawnLine, Line, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"
import { slideHeight, slideWidth } from "@/daydream/lettering"

type Outline = readonly (readonly [number, number])[]
const tip: Outline = [
  [-62, 0],
  [-38, -0.62],
  [-14, -0.96],
  [16, -0.7],
  [30, -0.36],
  [58, 0],
]
const tipShade: Outline = [...tip.slice(2), [6, 0], [-4, -0.5]]
const body: Outline = [
  [-124, 0],
  [124, 0],
  [112, 0.34],
  [70, 0.7],
  [14, 0.99],
  [-46, 0.78],
  [-104, 0.4],
]
const bodyShade: Outline = [[8, 0], ...body.slice(1, 5), [30, 0.44]]
const shoulders = [112, 86, 50]

export function Iceberg({
  room: { x, y, width, height },
  detail: { tags = daydreamFigureCopy.iceberg.tags },
}: FigureProps<"iceberg">) {
  const wide = width > 420
  const center = x + width * (wide ? 0.36 : 0.44)
  const sea = y + height * 0.3
  const scale = Math.min(width, 380) / 380
  const outline = (points: Outline): string =>
    `M${points
      .map(([across, down]) => {
        const reach = height * (down < 0 ? 0.3 : 0.7)
        return `${(center + across * scale).toFixed(1)} ${(sea + down * reach).toFixed(1)}`
      })
      .join("L")}z`
  const shore = wide ? 0 : x - 28
  const waves = `M${shore} ${sea}q20-7 40 0${"t40 0".repeat((slideWidth - shore) / 40)}`
  const [above = "", ...below] = tags
  const tagX = wide ? x + width * 0.66 : center + 72 * scale
  const marks = [
    { text: above, y: sea - height * 0.12, from: center + 36 * scale, weight: 500 },
    ...(wide ? below : []).map((text, index) => ({
      text,
      y: sea + height * (0.18 + index * 0.2),
      from: center + (shoulders[index] ?? 0) * scale,
      weight: 700,
    })),
  ]
  return (
    <>
      <Bar
        x={shore}
        y={sea}
        width={slideWidth - shore}
        height={slideHeight - sea}
        fill={tone.second}
        opacity={0.16}
        {...move("hang", 340)}
      />
      <g {...move("rise", 480)}>
        <path d={outline(tip)} fill={tone.ink} />
        <path d={outline(tipShade)} fill={tone.paper} opacity={0.25} />
      </g>
      <g {...move("hang", 620)}>
        <path d={outline(body)} fill={tone.accent} />
        <path d={outline(bodyShade)} fill="var(--dream-soft-shade)" />
      </g>
      <DrawnLine d={waves} color={tone.paper} width={6} strokeLinecap="butt" at={400} />
      <DrawnLine d={waves} color={tone.ink} at={400} />
      {marks.map((mark, index) => (
        <g key={mark.text} {...move("fade", 820 + index * 110)}>
          <Line d={`M${mark.from} ${mark.y - 5}H${tagX - 8}`} color={tone.ink} width={1.2} />
          <Words x={tagX} y={mark.y} size={16} weight={mark.weight} fill={tone.ink}>
            {mark.text}
          </Words>
        </g>
      ))}
      {!wide &&
        below.slice(0, 2).map((text, index) => (
          <Words
            key={text}
            x={center}
            y={sea + height * (0.25 + index * 0.12)}
            size={16 - index * 2}
            weight={700 - index * 100}
            fill={tone.onAccent}
            anchor="middle"
            {...move("fade", 980 + index * 80)}
          >
            {text}
          </Words>
        ))}
    </>
  )
}
