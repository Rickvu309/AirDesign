import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { Bar, DrawnLine, Words } from "@/daydream/draw"
import type { FigureProps } from "@/daydream/figures/figure"
import { tone } from "@/daydream/looks"
import { move } from "@/daydream/moves"

const { today, roles } = daydreamFigureCopy.org
const boxHeight = 52

export function Org({ room: { x, y, width, height } }: FigureProps<"org">) {
  const wide = width > 420
  const step = wide ? width / roles.length : (height - boxHeight - 12) / roles.length
  const you = { x: wide ? x + width / 2 - 72 : x, y: y + 2 }
  const boxWidth = wide ? step - 14 : width - 48
  const trunk = wide ? x + width / 2 : x + 20
  const low = y + height - boxHeight - 4
  const fork = (you.y + boxHeight + low) / 2
  const boxes = roles.map((_, index) =>
    wide ? { x: x + index * step + 7, y: low } : { x: x + 48, y: you.y + boxHeight + 12 + index * step },
  )
  return (
    <>
      {boxes.map((box, index) => (
        <DrawnLine
          key={index}
          d={
            wide
              ? `M${trunk} ${you.y + boxHeight}V${fork}H${box.x + boxWidth / 2}V${box.y}`
              : `M${trunk} ${you.y + boxHeight}V${box.y + (step - 8) / 2}H${box.x}`
          }
          color={tone.ink}
          at={480 + index * 60}
        />
      ))}
      <Bar {...you} width={144} height={boxHeight} rx={3} fill={tone.ink} {...move("stretch", 380)} />
      <Words
        x={you.x + 72}
        y={you.y + 32}
        size={17}
        weight={700}
        fill={tone.paper}
        anchor="middle"
        {...move("fade", 640)}
      >
        {today}
      </Words>
      {roles.map(([role, who], index) => {
        const box = boxes[index]!
        const tall = wide ? boxHeight : step - 8
        const open = index > 0
        return (
          <g key={role} fill={open ? tone.onAccent : tone.ink} {...move("drop", 640 + index * 100)}>
            <Bar {...box} width={boxWidth} height={tall} rx={3} fill={open ? tone.accent : tone.faint} />
            <Words x={box.x + 12} y={box.y + (wide ? 22 : tall / 2 + 6)} size={wide ? 15 : 17} weight={700}>
              {role}
            </Words>
            <Words
              x={wide ? box.x + 12 : box.x + boxWidth - 12}
              y={box.y + (wide ? 41 : tall / 2 + 5)}
              size={wide ? 13 : 14}
              anchor={wide ? "start" : "end"}
            >
              {who}
            </Words>
          </g>
        )
      })}
    </>
  )
}
