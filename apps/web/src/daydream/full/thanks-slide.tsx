import { daydreamFigureCopy } from "@/copy/daydream-figure-copy"
import { DrawnLine } from "@/daydream/draw"
import type { FullProps } from "@/daydream/figures/figure"
import { Big, Caption } from "@/daydream/lettering"
import { serif, tone, type Look } from "@/daydream/looks"
import { sizeFor } from "@/daydream/measure"

const copy = daydreamFigureCopy.thanks
const farewells = [
  [/^(?:end|good|bye|fin)/i, copy.end],
  [/^gra/i, copy.gracias],
  [/^merci/i, copy.merci],
  [/^danke/i, copy.danke],
] as const

export function ThanksSlide({
  word,
  look,
  turn,
  detail: { big = farewells.find(([said]) => said.test(word))?.[1] ?? copy.thanks, sub = copy.sub },
}: FullProps<"thanks">) {
  const hand: Look = turn % 3 === 2 ? look : { ...look, font: serif, italic: true, weight: 400, tracking: -0.035 }
  const [ink, wave] = turn % 3 === 1 ? [tone.accent, tone.ink] : [tone.ink, tone.accent]
  const size = sizeFor(big, hand, 560, 200)
  return (
    <>
      <Big text={big} look={hand} x={34} y={140 - size / 2} size={size} color={ink} moving="rise" step={55} />
      <svg viewBox="0 0 640 360">
        <DrawnLine
          d={`M40 ${182 + size * 0.5}q35-26 70 0t70 0 70 0 70 0 70 0 70 0 70 0 70 0`}
          color={wave}
          width={6}
          at={560}
        />
      </svg>
      <Caption x={36} y={306} color={tone.ink} style={{ fontSize: 21 }}>
        {sub}
      </Caption>
    </>
  )
}
