import { memo, useEffect, useLayoutEffect, useRef } from "react"
import { CardBody, Hand } from "@/daydream/slide-card"
import { handPath } from "@/daydream/layouts"
import { looks, tone } from "@/daydream/looks"
import { curves } from "@/daydream/moves"
import { construct, undraw, type Playing } from "@/daydream/player"
import type { Slide } from "@/daydream/slides"
import { TitleCard, titleLook } from "@/daydream/title"

const foldFrames: Keyframe[] = [
  { transform: "perspective(900px) rotateX(0)", opacity: 1 },
  { transform: "perspective(900px) rotateX(-64deg)", opacity: 1, offset: 0.75 },
  { transform: "perspective(900px) rotateX(-92deg)", opacity: 0 },
]

const popFrames: Keyframe[] = [
  { transform: "scale(1)", opacity: 1 },
  { transform: "scale(1.09)", opacity: 1, offset: 0.55, easing: "ease-out" },
  { transform: "scale(1.2)", opacity: 0 },
]

const burstFrames: Keyframe[] = [
  { transform: "scale(.82)", opacity: 0 },
  { opacity: 1, offset: 0.3 },
  { transform: "scale(1.12)", opacity: 0 },
]

const rays = Array.from({ length: 14 }, (_, index) => {
  const angle = (index / 14) * Math.PI * 2 + 0.2
  const [x, y] = [Math.cos(angle), Math.sin(angle)]
  const reach = Math.min(320 / Math.abs(x), 180 / Math.abs(y)) + 6
  const at = (far: number) => `${(320 + x * far).toFixed(1)} ${(180 + y * far).toFixed(1)}`
  return `M${at(reach)}L${at(reach + 40)}`
}).join("")

function fold(card: HTMLElement, drawn: HTMLElement | null): Animation {
  if (drawn !== null) undraw(drawn)
  card.style.transformOrigin = "50% 0"
  return card.animate(foldFrames, {
    duration: 260,
    delay: drawn === null ? 0 : 220,
    easing: "cubic-bezier(.5,0,.8,.4)",
    fill: "both",
  })
}

function pop(card: HTMLElement, burst: Element, order: number): Animation {
  const delay = order * 28
  card.animate(popFrames, { duration: 210, delay, easing: curves.out, fill: "both" })
  return burst.animate(burstFrames, { duration: 340, delay: delay + 70, easing: curves.out, fill: "both" })
}

type SlideViewProps = {
  slide: Slide
  still: boolean
  fonts: number
  onGone: (id: number) => void
}

export const SlideView = memo(function SlideView({ slide, still, fonts, onGone }: SlideViewProps) {
  const card = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const burst = useRef<SVGSVGElement>(null)
  const playing = useRef<Playing>(undefined)
  const { id, phase, order, build } = slide
  const path = slide.kind === "figure" ? handPath(slide.spec.family, slide.lay) : undefined
  const look = slide.kind === "figure" ? slide.look : titleLook(slide.title)

  useLayoutEffect(() => {
    if (still || path === undefined || card.current === null) return
    playing.current?.stop()
    playing.current = construct(card.current, build, path)
  }, [build])

  useLayoutEffect(() => {
    if (phase === "here" || card.current === null || burst.current === null) return
    if (still) return onGone(id)
    playing.current?.stop()
    const ending = phase === "folding" ? fold(card.current, body.current) : pop(card.current, burst.current, order)
    const gone = () => onGone(id)
    void ending.finished.then(gone, gone)
  }, [phase, order, id, still, onGone])

  useEffect(() => () => playing.current?.stop(), [])

  return (
    <div data-part="slide" data-slide={id} data-phase={phase}>
      <div ref={card} data-part="card" data-look={look}>
        {slide.kind === "title" ? (
          <TitleCard key={fonts} title={slide.title} still={still} />
        ) : (
          <div key={build.turn} ref={body} data-part="body">
            <CardBody
              key={fonts}
              spec={slide.spec}
              look={looks[slide.look]}
              lay={slide.lay}
              say={slide.say}
              hand={!still && build.hand}
            />
          </div>
        )}
        <div data-part="veil" />
        <Hand index={id} />
      </div>
      <svg ref={burst} data-part="burst" data-look={look} viewBox="0 0 640 360">
        <path
          d={rays}
          fill="none"
          stroke={looks[look].accent === "white" ? "var(--primary)" : tone.accent}
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  )
})
