import type { Room } from "@/daydream/figures/figure"
import type { Clear, Size } from "@/daydream/space/ring"

export type Zone = { readonly stage: Size; readonly clear: Clear }

const roomIn = (element: Element, stage: DOMRect): Room => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { x: left - stage.left, y: top - stage.top, width, height }
}

export function zoneAround(sky: HTMLElement, box: HTMLElement, headline: HTMLElement): Zone {
  const stage = sky.getBoundingClientRect()
  const words = roomIn(headline, stage)
  const y = Math.min(words.y, roomIn(box.previousElementSibling ?? headline, stage).y)
  return {
    stage: { width: stage.width, height: stage.height },
    clear: { box: roomIn(box, stage), headline: { ...words, y, height: words.y + words.height - y } },
  }
}
