import { showEnds } from "./show"
import { openView, type Parts } from "./view"

const longestFrame = 0.05

export function playShow(parts: Parts, onEnd: () => void) {
  const { root } = parts
  let ticket = 0
  let time = 0
  let phase: "waiting" | "playing" | "ended" | "stopped" = "waiting"
  let redraw = () => {}

  async function start() {
    await document.fonts.ready
    if (phase !== "waiting") return
    const view = openView(parts)
    if (!view) {
      onEnd()
      return
    }
    redraw = () => {
      view.measure()
      view.draw(time)
    }
    phase = "playing"
    view.draw(time)
    root.toggleAttribute("data-showing", true)
    let last: number | undefined
    const step = (now: number) => {
      time = Math.min(showEnds, time + Math.min(longestFrame, (now - (last ?? now)) / 1000))
      last = now
      view.draw(time)
      if (time < showEnds) ticket = window.requestAnimationFrame(step)
      else {
        phase = "ended"
        onEnd()
      }
    }
    ticket = window.requestAnimationFrame(step)
  }

  const onResize = () => redraw()
  window.addEventListener("resize", onResize)
  void start()

  const stop = () => {
    if (phase === "ended") return
    phase = "stopped"
    window.cancelAnimationFrame(ticket)
    redraw = () => {}
    root.toggleAttribute("data-showing", false)
  }
  return {
    stop,
    close: () => {
      stop()
      window.removeEventListener("resize", onResize)
    },
  }
}
