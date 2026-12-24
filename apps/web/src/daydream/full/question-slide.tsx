import { daydreamAnswers } from "@/copy/daydream-copy"
import type { FullProps } from "@/daydream/figures/figure"
import { Big, Block, Head, slideHeight } from "@/daydream/lettering"
import { accentIsInk, loudInk, tone } from "@/daydream/looks"
import { capital, sizeFor } from "@/daydream/measure"
import { move } from "@/daydream/moves"

const answers = new Map<string, string>(Object.entries(daydreamAnswers))

export function QuestionSlide({ word, look, turn }: FullProps<"question">) {
  const asked = capital(word.replace(/['’]s$/, ""))
  const key = asked.toLowerCase()
  const answer = answers.get(key) ?? answers.get(key.replace(/s$/, "")) ?? daydreamAnswers.question
  if (turn % 3 === 1)
    return (
      <>
        <Block x={0} y={0} width={290} height={slideHeight} color={tone.panel} {...move("hang", 40)} />
        <div data-part="crop" style={{ left: 0, width: 290 }}>
          <Big text="?" look={look} x={40} y={-30} size={420} color={tone.onPanel} moving="pop" at={220} />
        </div>
        <Big
          text={asked}
          look={look}
          x={326}
          y={40}
          size={sizeFor(asked, look, 260, 110)}
          color={tone.ink}
          moving="rise"
        />
        <Head
          text={answer}
          look={look}
          x={326}
          y={230}
          width={270}
          height={96}
          most={28}
          color={tone.quiet}
          hang="bottom"
        />
      </>
    )
  if (turn % 3 === 2) {
    const size = sizeFor(asked, look, 566, 230)
    return (
      <>
        <Block
          x={400}
          y={-70}
          width={330}
          height={330}
          color={accentIsInk(look) ? tone.faint : tone.accent}
          round
          {...move("pop", 60)}
        />
        <div data-part="mask" style={{ top: 336 - size }}>
          <Big text={asked} look={look} x={30} y={0} size={size} color={tone.ink} />
        </div>
        <Head text={answer} look={look} x={36} y={34} width={330} height={80} most={28} color={tone.ink} />
      </>
    )
  }
  const size = sizeFor(`${asked}?`, look, 566, 196)
  const rule = Math.max(size + 46, 236)
  return (
    <>
      <div data-part="mask" style={{ top: rule - size - 32 }}>
        <Big text={`${asked}?`} look={look} x={30} y={0} size={size} color={tone.ink} />
      </div>
      <Block x={36} y={rule} width={568} height={5} color={tone.accent} {...move("wide", 300)} />
      <Head text={answer} look={look} x={36} y={rule + 20} width={560} height={76} most={38} color={loudInk(look)} />
    </>
  )
}
