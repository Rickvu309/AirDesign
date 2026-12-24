import { curves } from "@/daydream/moves"

const turns = new WeakMap<HTMLElement, { readonly side: number; readonly animation: Animation }>()

const edgeOn = (side: number): string => `perspective(1400px) rotateY(${String(88 * side)}deg) scale(1.04)`

export function turnCard(card: HTMLElement, swap: () => void): void {
  const before = turns.get(card)
  before?.animation.cancel()
  const side = -(before?.side ?? -1)
  const away = card.animate([{ transform: "perspective(1400px) rotateY(0)" }, { transform: edgeOn(side) }], {
    duration: 150,
    easing: "cubic-bezier(.4,0,1,.7)",
    fill: "both",
  })
  turns.set(card, { side, animation: away })
  void away.finished.then(() => {
    swap()
    const back = card.animate([{ transform: edgeOn(-side) }, { transform: "none" }], {
      duration: 640,
      easing: curves.soft,
    })
    away.cancel()
    turns.set(card, { side, animation: back })
  }, swap)
}
