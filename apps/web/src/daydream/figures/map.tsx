import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, Dot, DrawnLine, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { land } from "@/daydream/figures/land"
import { figureFont, tone } from "@/daydream/looks"
import { clamp, widthOf } from "@/daydream/measure"
import { move } from "@/daydream/moves"
import { places } from "@/daydream/places"

type Pin = readonly [east: number, north: number, name?: string | undefined]

const { newYork, london, singapore, sydney } = daydreamFigureCopy.map
const cities: readonly Pin[] = [
  [-74, 40.7, newYork],
  [0, 51.5, london],
  [55, 25],
  [104, 1.3, singapore],
  [-47, -23],
  [151, -34, sydney],
]
const strips = 14

const around = (east: number, north: number, name?: string): readonly Pin[] => [
  [east, north, name],
  [east - 24, north + 11],
  [east + 26, north + 6],
  [east + 12, north - 15],
]

export function WorldMap({ room: { x, y, width, height }, look, detail: { place = "", label } }: FigureProps<"map">) {
  const here = places.get(place)
  const scale = width / (here === undefined ? 330 : 140)
  const [east, north] =
    here === undefined ? [10, 12] : [Math.max(-115, Math.min(here[0], 100), here[0] - 45), clamp(here[1], -38, 52)]
  const at = ([lon, lat]: Pin | (typeof land)[number]) =>
    [
      Math.round(x + width / 2 + (lon - east) * scale),
      Math.round(y + height / 2 - (lat - north) * scale * 1.12),
    ] as const
  const dots = land
    .map((each) => at(each))
    .filter(([left, top]) => left > x - 30 && left < x + width + 30 && top > y - 6 && top < y + height + 6)
  const strip = (left: number): number => clamp(Math.floor(((left - x) / width) * strips), 0, strips - 1)
  const pins = here === undefined ? cities : around(...here, label)
  const [homeX, homeY] = at(pins[0]!)
  const lettering = { ...look, font: figureFont(look), weight: 600, italic: false, tracking: 0 }
  return (
    <>
      {Array.from({ length: strips }, (_, index) => (
        <path
          key={index}
          d={dots.flatMap(([left, top]) => (strip(left) === index ? [`M${left} ${top}h0`] : [])).join("")}
          stroke={tone.faint}
          strokeWidth={scale * 3.24}
          strokeLinecap="round"
          {...move("rise", 340 + index * 45)}
        />
      ))}
      {pins.slice(1).map((pin, index) => {
        const [left, top] = at(pin)
        const crest = Math.min(homeY, top) - Math.abs(left - homeX) * 0.26 - 10
        return (
          <DrawnLine
            key={index}
            d={`M${homeX} ${homeY}Q${(homeX + left) / 2} ${crest} ${left} ${top}`}
            color={tone.accent}
            width={2.2}
            at={760 + index * 90}
          />
        )
      })}
      {pins.map((pin, index) => {
        const [left, top] = at(pin)
        const home = here !== undefined && index === 0
        const start = 700 + index * 90
        const [, , name] = pin
        const tag = name === undefined ? 0 : (widthOf(name, lettering) * 14) / 100 + 18
        const drop = home ? 30 : 13
        const fits = top + drop + 26 < y + height
        const [tagLeft, tagTop] = fits ? [left - tag / 2, top + drop] : [left - tag - drop, top - 12]
        return (
          <g key={index}>
            {home && (
              <g opacity=".25">
                <Dot x={left} y={top} r={24} fill={tone.accent} {...move("pop", start)} />
              </g>
            )}
            <Dot x={left} y={top} r={home ? 10 : 6} fill={tone.accent} {...move("pop", start)} />
            <Dot x={left} y={top} r={home ? 4 : 2.4} fill={tone.paper} {...move("pop", start)} />
            {name !== undefined && (
              <g {...move("rise", start + 200)}>
                <Bar x={tagLeft} y={tagTop} width={tag} height={24} rx={4} fill={tone.ink} />
                <Words x={tagLeft + tag / 2} y={tagTop + 17} size={14} weight={600} fill={tone.paper} anchor="middle">
                  {name}
                </Words>
              </g>
            )}
          </g>
        )
      })}
    </>
  )
}
