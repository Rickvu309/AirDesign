import { memo, type ReactNode } from "react"
import { daydreamCopy } from "@/copy/daydream-copy"
import type { Family, Spec } from "@/daydream/families"
import type { Figure } from "@/daydream/figures/figure"
import { figures } from "@/daydream/figures/registry"
import { Block, Head, slideHeight } from "@/daydream/lettering"
import { layoutAt, type Layout } from "@/daydream/layouts"
import { figureFont, tone, type Look } from "@/daydream/looks"
import { seeded } from "@/daydream/measure"
import { move } from "@/daydream/moves"

function Guides({ head, room }: Layout) {
  return (
    <>
      <div
        data-part="outline"
        style={{ left: room.x - 8, top: room.y - 8, width: room.width + 16, height: room.height + 16 }}
      >
        <s />
        <s />
        <s />
        <s />
      </div>
      <div data-guide="left" style={{ left: head.x }} />
      <div data-guide="left" style={{ left: room.x + room.width }} />
      <div data-guide="top" style={{ top: head.y }} />
      <div data-guide="top" style={{ top: room.y + room.height }} />
    </>
  )
}

type CardProps = {
  readonly spec: Spec
  readonly look: Look
  readonly lay: number
  readonly say: number
  readonly hand: boolean
}

function drawn<Which extends Family>(figure: Figure<Which>, spec: Spec<Which>, card: CardProps): ReactNode {
  const { look, lay, say, hand } = card
  if (figure.kind === "full") return <figure.draw word={spec.word} look={look} detail={spec.detail} turn={lay} />
  const layout = layoutAt(lay)
  const text = spec.heads[say % spec.heads.length] ?? ""
  return (
    <>
      {layout.panel && <Block x={0} y={0} width={248} height={slideHeight} color={tone.panel} {...move("hang", 20)} />}
      <svg viewBox="0 0 640 360" fontFamily={figureFont(look)}>
        <figure.draw room={layout.room} look={look} detail={spec.detail} random={seeded(spec.family + spec.word)} />
      </svg>
      <Head text={text} look={look} {...layout.head} color={layout.panel ? tone.onPanel : tone.ink} />
      {hand && <Guides {...layout} />}
    </>
  )
}

export const CardBody = memo(function CardBody(card: CardProps) {
  return drawn(figures[card.spec.family] as Figure<Family>, card.spec, card)
})

export function Hand({ index }: { index: number }) {
  const color = `var(--dream-hand-${String(index % 4)})`
  return (
    <div data-part="hand">
      <svg viewBox="0 0 24 24">
        <path
          d="M3 2l7 19 3-8 8-3z"
          fill={color}
          stroke="var(--dream-white)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
      <span style={{ background: color }}>{daydreamCopy.agent}</span>
    </div>
  )
}
