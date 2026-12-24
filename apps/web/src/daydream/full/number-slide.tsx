import { daydreamCounts } from "@/copy/daydream-copy"
import { arc, Bar, DrawnLine, Line, ring } from "@/daydream/draw"
import type { FullProps } from "@/daydream/figures/figure"
import { Block, Head, Rolling, slideWidth } from "@/daydream/lettering"
import { lookFor, serif, tone, type Look } from "@/daydream/looks"
import { clamp, sizeFor, widthOf } from "@/daydream/measure"
import { move } from "@/daydream/moves"

function meaningOf(count: string): string {
  if (count.endsWith("%")) return Number.parseFloat(count) > 50 ? daydreamCounts.half : daydreamCounts.share
  if (/[$€£]/.test(count)) return daydreamCounts.money
  return Number(count) < 13 ? daydreamCounts.few : daydreamCounts.many
}

const cells = 25

export function NumberSlide({
  detail: { count = "", sub = meaningOf(count) },
  look: asked,
  turn,
}: FullProps<"number">) {
  const look = lookFor(asked, count)
  const line: Look = {
    ...look,
    weight: look.font === serif ? 400 : 500,
    tracking: look.tracking * 0.6,
    leading: 1.1,
  }
  const share = count.endsWith("%") ? clamp(Number.parseFloat(count) / 100, 0.02, 0.999) : 0.72
  if (turn % 3 === 1) {
    const size = sizeFor(count, look, 185, 210)
    return (
      <>
        <svg viewBox="0 0 640 360">
          <Line d={ring(320, 162, 138)} color={tone.faint} width={16} />
          <DrawnLine d={arc(320, 162, 138, 0, share)} color={tone.accent} width={16} at={300} />
        </svg>
        <Rolling
          text={count}
          look={look}
          x={320 - (widthOf(count, look) * size) / 200}
          y={162 - size / 2}
          size={size}
        />
        <div data-part="middle">
          <Head text={sub} look={line} x={40} y={318} width={560} height={30} most={24} color={tone.ink} />
        </div>
      </>
    )
  }
  const size = sizeFor(count, look, 540, 262)
  if (turn % 3 === 2)
    return (
      <>
        <Block x={0} y={0} width={slideWidth} height={92} color={tone.panel} {...move("wide", 40)} />
        <Head text={sub} look={line} x={36} y={27} width={560} height={42} most={36} color={tone.onPanel} />
        <Rolling text={count} look={look} x={30} y={352 - size * 0.96} size={size} at={380} />
      </>
    )
  return (
    <>
      <Rolling text={count} look={look} x={30} y={12} size={size} at={260} color={tone.accent} />
      <svg viewBox="0 0 640 360">
        {Array.from({ length: cells }, (_, index) => (
          <Bar
            key={index}
            x={36 + index * 22.8}
            y={326}
            width={19}
            height={10}
            fill={index < share * cells ? tone.accent : tone.faint}
            {...move("grow", 420 + index * 22)}
          />
        ))}
      </svg>
      <Head text={sub} look={line} x={36} y={254} width={540} height={62} most={28} color={tone.ink} />
    </>
  )
}
