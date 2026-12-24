import { curves, movingOf } from "@/daydream/moves"

export type Build = {
  readonly turn: number
  readonly delay: number
  readonly speed: number
  readonly from: number
  readonly hand: boolean
}

export type Point = readonly [x: number, y: number]
export type Playing = { readonly stop: () => void }

const parts = (card: HTMLElement) => card.querySelectorAll<HTMLElement | SVGElement>("[data-move]")

function animateParts(card: HTMLElement, { delay, speed, from }: Pick<Build, "delay" | "speed" | "from">) {
  const animations: Animation[] = []
  let end = 0
  for (const part of parts(card)) {
    if (from > 0 && !(Number(part.dataset.letter) >= from)) continue
    const { ms, easing, frames, origin } = movingOf(part)
    const start = delay + (from > 0 ? 0 : Number(part.dataset.at)) / speed
    if (origin !== undefined) part.style.transformOrigin = origin
    end = Math.max(end, start + ms / speed)
    animations.push(part.animate(frames, { duration: ms / speed, delay: start, easing, fill: "both" }))
  }
  return { animations, end }
}

function drawGuides(card: HTMLElement, { delay, speed }: Build): Animation[] {
  const guides = [...card.querySelectorAll<HTMLElement>("[data-guide]")].map((guide, index) => {
    const start = guide.dataset.guide === "left" ? "scaleY(0)" : "scaleX(0)"
    return guide.animate(
      [
        { transform: start, opacity: 1 },
        { transform: "none", opacity: 1, offset: 0.2, easing: "linear" },
        { opacity: 1, offset: 0.8 },
        { transform: "none", opacity: 0 },
      ],
      { duration: 1150 / speed, delay: delay + index * 40, easing: curves.out, fill: "both" },
    )
  })
  const outline = card.querySelector('[data-part="outline"]')?.animate(
    [
      { clipPath: "inset(0 100% 100% 0)", opacity: 1 },
      { clipPath: "inset(-8px)", opacity: 1, offset: 0.36, easing: "linear" },
      { opacity: 1, offset: 0.8 },
      { clipPath: "inset(-8px)", opacity: 0 },
    ],
    { duration: 1000 / speed, delay: delay + 280 / speed, easing: curves.swing, fill: "both" },
  )
  return outline === undefined ? guides : [...guides, outline]
}

const handStops = [0.09, 0.34, 0.42, 0.62, 0.86]

function moveHand(hand: Element, points: readonly Point[], { delay, speed }: Build): Animation {
  const at = ([x, y]: Point) => `translate(${String(x)}px,${String(y)}px)`
  return hand.animate(
    [
      { transform: at([660, 380]), opacity: 0 },
      ...points.map((point, index) => ({ transform: at(point), opacity: 1, offset: handStops[index]! })),
      { transform: at([690, 300]), opacity: 0 },
    ],
    { duration: 1750 / speed, delay, easing: "cubic-bezier(.5,0,.2,1)", fill: "both" },
  )
}

export function construct(card: HTMLElement, build: Build, points: readonly Point[]): Playing {
  const { animations } = animateParts(card, build)
  if (build.hand) {
    animations.push(...drawGuides(card, build))
    const hand = card.querySelector('[data-part="hand"]')
    if (hand !== null) animations.push(moveHand(hand, points, build))
  }
  const stop = () => {
    for (const animation of animations) animation.cancel()
  }
  void Promise.all(animations.map((animation) => animation.finished)).then(stop, () => undefined)
  return { stop }
}

const undrawing = 300

export function undraw(card: HTMLElement): void {
  const { animations, end } = animateParts(card, { delay: 0, speed: 1, from: 0 })
  for (const animation of animations) {
    animation.currentTime = end
    animation.playbackRate = -end / undrawing
  }
}
