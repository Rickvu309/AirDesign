import * as doom from "@airdesign/doom"
import { useLayoutEffect, useRef, type RefObject } from "react"
import { agentArrivals } from "@/editing/agent-arrivals"
import { playArrival, reducedMotion, type Playing } from "@/editing/trace-spark"

type Arrival = {
  readonly surface: HTMLElement
  readonly layer: HTMLElement
}

type Running = { readonly layer: HTMLElement; readonly node: HTMLElement; readonly play: Playing }

function inView(board: HTMLElement, surface: HTMLElement): boolean {
  const tile = surface.getBoundingClientRect()
  const room = board.getBoundingClientRect()
  return tile.right > room.left && tile.left < room.right && tile.bottom > room.top && tile.top < room.bottom
}

export function useGridArrival(
  ref: RefObject<HTMLDivElement | null>,
  view: doom.Doom,
  caught: () => doom.Rev,
  active: boolean,
) {
  const seen = useRef(view)
  const pending = useRef(new Map<doom.NodeId, Arrival>())
  const playing = useRef(new Map<doom.NodeId, Running>())
  const observing = useRef<MutationObserver>(null)

  useLayoutEffect(() => {
    const waiting = pending.current
    const running = playing.current
    const motion = reducedMotion()
    const stop = () => {
      waiting.clear()
      for (const { play } of running.values()) play.stop()
      running.clear()
      observing.current?.disconnect()
    }
    motion.addEventListener("change", stop)
    return () => {
      motion.removeEventListener("change", stop)
      stop()
    }
  }, [active])

  useLayoutEffect(() => {
    const before = seen.current
    seen.current = view
    const root = ref.current
    if (root === null || !active || reducedMotion().matches) return
    const waiting = pending.current
    const running = playing.current
    for (const [id, { play }] of running)
      if (view.revs.get(id) !== before.revs.get(id)) {
        play.stop()
        running.delete(id)
      }

    const arrivals = agentArrivals(before, view, caught())
    if (arrivals.size > 0) {
      const surfaces = new Map(
        [...root.querySelectorAll<HTMLElement>("[data-view-paint]")]
          .filter((surface) => inView(root, surface))
          .map((surface) => [surface.dataset.viewPaint, surface]),
      )
      for (const [id, arrival] of arrivals) {
        if (arrival.kind !== "made") continue
        const surface = surfaces.get(doom.slideOf(view, id) ?? undefined)
        const layer = surface?.querySelector<HTMLElement>("[data-view-arrival]")
        if (surface !== undefined && layer != null) waiting.set(id, { layer, surface })
      }
    }
    for (const id of waiting.keys())
      if (arrivals.get(id)?.kind !== "made" && view.revs.get(id) !== before.revs.get(id)) waiting.delete(id)
    if (waiting.size === 0 && running.size === 0) return

    let order = 0
    const paint = () => {
      for (const [id, { layer, node, play }] of running)
        if (!root.contains(layer) || !root.contains(node)) {
          play.stop()
          running.delete(id)
        }
      for (const [id, { surface, layer }] of waiting) {
        if (!root.contains(layer) || !inView(root, surface) || !view.nodes.has(id)) {
          waiting.delete(id)
          continue
        }
        if (
          surface.querySelector("[data-slide-paint]") === null ||
          surface.matches("[data-fonts-pending]") ||
          surface.querySelector("[data-fonts-pending]") !== null
        )
          continue
        waiting.delete(id)
        const node = surface.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`)
        if (node === null) continue
        const width = layer.offsetWidth
        const scale = width === 0 ? 1 : layer.getBoundingClientRect().width / width
        const play = playArrival(layer, node, "made", order++, scale)
        running.set(id, { layer, node, play })
        void play.ended.then(() => {
          if (running.get(id)?.play === play) running.delete(id)
          if (waiting.size === 0 && running.size === 0) observing.current?.disconnect()
        })
      }
      if (waiting.size === 0 && running.size === 0) observer.disconnect()
    }
    const observer = new window.MutationObserver(paint)
    observing.current = observer
    paint()
    if (waiting.size > 0 || running.size > 0)
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["data-fonts-pending"],
      })
    return () => {
      observer.disconnect()
      observing.current = null
    }
  }, [ref, view, caught, active])
}
