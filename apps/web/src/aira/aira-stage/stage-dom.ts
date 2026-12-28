import type { Front } from "./ledge"
import type { Landing } from "./props"
import type { Inks } from "./slide-art"
import { clamp, mixInk } from "@/motion/motion"
import { readTyped } from "./typed-words"

const strip = 40
const normalLine = 1.2
const pop = [{ transform: "scale(1.2, 0.78)" }, { transform: "scale(0.95, 1.07)", offset: 0.4 }, { transform: "none" }]

export function readStage(canvas: HTMLCanvasElement, pen: CanvasRenderingContext2D, panel: HTMLElement) {
  const box = () => panel.querySelector<HTMLElement>("[data-slot='prompt-input']")
  const field = () => panel.querySelector<HTMLTextAreaElement>("[data-slot='prompt-input'] textarea")

  function placeOf(element: Element) {
    const outer = panel.getBoundingClientRect()
    const { left, top, width, height } = element.getBoundingClientRect()
    return { x: left - outer.left, y: top - outer.top, width, height }
  }

  function thumb(row: number) {
    const plan = [...panel.querySelectorAll("[data-aira-plan-rows]")].at(-1)
    return plan?.querySelectorAll("[data-plan-state]")[row]?.querySelector<HTMLElement>(".aira-plan-thumb")
  }

  function hexOf(token: string) {
    pen.fillStyle = getComputedStyle(panel).getPropertyValue(token).trim()
    return pen.fillStyle
  }

  return {
    inks: (): Inks => {
      const blue = hexOf("--primary")
      const ink = hexOf("--foreground")
      const paper = hexOf("--background")
      return {
        blue,
        ink,
        paper,
        hands: hexOf("--aira-hands"),
        middle: mixInk(blue, paper, 0.34),
        pale: mixInk(blue, paper, 0.62),
        edge: mixInk(hexOf("--line"), ink, 0.14),
      }
    },
    resize: () => {
      const { width, height } = panel.getBoundingClientRect()
      const dense = Math.min(window.devicePixelRatio, 2)
      const wide = Math.round(width * dense)
      const high = Math.round(height * dense)
      const changed = canvas.width !== wide || canvas.height !== high
      if (changed) {
        canvas.width = wide
        canvas.height = high
      }
      pen.setTransform(dense, 0, 0, dense, 0, 0)
      return { width, height, changed }
    },
    front: (): Front | undefined => {
      const element = panel.querySelector<HTMLElement>("[data-aira-queue]") ?? box()
      if (element === null) return undefined
      const { x, y, width } = placeOf(element)
      const ring = Number.parseFloat(getComputedStyle(element).borderTopWidth) > 0 ? 0 : 1
      return { element, ring, x: x - ring, y: y - ring, width: width + ring * 2 }
    },
    home: () => {
      const slot = panel.querySelector("[data-aira-home]")
      return slot === null ? undefined : placeOf(slot)
    },
    font: () => {
      const input = field()
      return input === null ? "" : getComputedStyle(input).font
    },
    typed: (text: string) => {
      const input = field()
      if (input === null) return { caret: 0, words: [] }
      const style = getComputedStyle(input)
      const { x, y, width, height } = placeOf(input)
      pen.font = style.font
      return readTyped(
        text,
        {
          x,
          width,
          bottom: y + height - Number.parseFloat(style.paddingBottom),
          lineHeight: Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * normalLine,
        },
        (each) => pen.measureText(each).width,
      )
    },
    hideHint: (hidden: boolean) => {
      field()?.toggleAttribute("data-aira-words", hidden)
    },
    landing: (row: number, from: { readonly x: number; readonly y: number }): Landing => {
      const target = thumb(row)
      const log = panel.querySelector("[role='log']")
      if (target === null || target === undefined || log === null) return { x: from.x, y: from.y - 60, hidden: true }
      const at = placeOf(target)
      const shown = placeOf(log)
      const y = at.y + at.height / 2
      const low = shown.y + shown.height - strip
      return { x: at.x + at.width / 2, y: clamp(y, shown.y - 14, low), hidden: y < shown.y || y > low }
    },
    landed: (row: number, wait = 0) => {
      thumb(row)?.animate(pop, { duration: 300, delay: wait, easing: "ease-out" })
    },
  }
}
