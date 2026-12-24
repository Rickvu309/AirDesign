import type * as doom from "@airdesign/doom"
import { useLayoutEffect, useRef, type RefObject } from "react"
import { agentArrivals } from "@/editing/agent-arrivals"
import { playArrival, reducedMotion, type Playing } from "@/editing/trace-spark"

export function useSlideArrival(layer: RefObject<HTMLElement | null>, view: doom.Doom, caught: () => doom.Rev): void {
  const seen = useRef<doom.Doom | null>(null)
  const playing = useRef(new Map<doom.NodeId, Playing>())

  useLayoutEffect(() => {
    const running = playing.current
    return () => {
      for (const each of running.values()) each.stop()
      running.clear()
    }
  }, [])

  useLayoutEffect(() => {
    const before = seen.current
    seen.current = view
    const host = layer.current
    if (before === null || host === null) return
    for (const [id, each] of playing.current)
      if (view.revs.get(id) !== before.revs.get(id)) {
        each.stop()
        playing.current.delete(id)
      }
    if (reducedMotion().matches) return
    const arrivals = agentArrivals(before, view, caught())
    if (arrivals.size === 0) return
    let order = 0
    for (const element of host.parentElement?.querySelectorAll<HTMLElement>("[data-node]:not([inert] *)") ?? []) {
      const id = element.dataset.node as doom.NodeId
      const arrival = arrivals.get(id)
      if (arrival === undefined) continue
      playing.current.get(id)?.stop()
      const trace = playArrival(host, element, arrival.kind, order++)
      playing.current.set(id, trace)
      void trace.ended.then(() => {
        if (playing.current.get(id) === trace) playing.current.delete(id)
      })
    }
  }, [layer, view, caught])
}
