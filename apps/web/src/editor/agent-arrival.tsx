import type * as doom from "@airdesign/doom"
import { agentShownName } from "@/copy/agent-runs-copy"
import { useLayoutEffect, useRef, type RefObject } from "react"
import { agentArrivals, agentSlide, agentSlides } from "@/editing/agent-arrivals"
import { playArrival, reducedMotion, type Playing } from "@/editing/trace-spark"
import { cursorLanding, hideAgentCursor, pointAgentCursor } from "./agent-cursor"

const idOf = (element: HTMLElement) => element.dataset.node as doom.NodeId

type CursorTarget = {
  readonly element: HTMLElement
  readonly name: string
  readonly wrote: doom.Rev
  readonly trace: ReturnType<typeof playArrival>
  readonly landing: NonNullable<ReturnType<typeof cursorLanding>>
}

export function AgentArrival({
  view,
  slide,
  caught,
  still,
}: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly caught: () => doom.Rev
  readonly still: string
}) {
  const layer = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const pointed = useRef<CursorTarget | null>(null)
  const seen = useRef<doom.Doom | null>(null)
  const playing = useRef(new Map<doom.NodeId, Playing>())

  useLayoutEffect(() => {
    const before = seen.current
    seen.current = view
    const host = layer.current
    if (before === null || host === null) return
    const pointer = cursor.current
    if (pointed.current !== null && !host.parentElement?.contains(pointed.current.element)) {
      pointed.current = null
      hideAgentCursor(pointer)
    }
    const caughtAt = caught()
    const arrivals = agentArrivals(before, view, caughtAt)
    const drawn = agentSlide(before, view, caughtAt) === slide
    for (const [id, each] of playing.current)
      if (arrivals.get(id)?.kind === "made" || (id !== slide && view.revs.get(id) !== before.revs.get(id))) {
        each.stop()
        playing.current.delete(id)
      }
    if ((arrivals.size === 0 && !drawn) || reducedMotion().matches) return
    const first = drawn ? 1 : 0
    if (drawn) {
      playing.current.get(slide)?.stop()
      const surface = host.parentElement?.querySelector<HTMLElement>("[data-slide-paint]") ?? host
      const border = playArrival(host, surface, "slide", 0)
      playing.current.set(slide, border)
      void border.ended.then(() => {
        if (playing.current.get(slide) === border) playing.current.delete(slide)
      })
    }
    const painted = [...(host.parentElement?.querySelectorAll<HTMLElement>("[data-node]") ?? [])]
    const { clientWidth, clientHeight } = host
    let order = first
    let target: CursorTarget | undefined
    for (const element of painted) {
      const id = idOf(element)
      const arrival = arrivals.get(id)
      if (arrival === undefined) continue
      playing.current.get(id)?.stop()
      const trace = playArrival(host, element, arrival.kind, order++)
      playing.current.set(id, trace)
      void trace.ended.then(() => {
        if (playing.current.get(id) === trace) playing.current.delete(id)
      })
      if (target !== undefined && arrival.run.wrote <= target.wrote) continue
      const landing = cursorLanding(trace, { clientWidth, clientHeight })
      if (landing !== undefined) target = { element, name: arrival.run.name, wrote: arrival.run.wrote, trace, landing }
    }
    if (pointer === null || target === undefined) return
    const { element, name, trace, landing } = target
    const size = { clientWidth, clientHeight }
    const stroke = trace.strokeFrom(landing, size)
    trace.meet(pointAgentCursor(pointer, idOf(element), agentShownName(name), landing, size, stroke), stroke)
    pointed.current = target
    void trace.ended.then(() => {
      if (pointed.current !== target) return
      pointed.current = null
      hideAgentCursor(pointer)
    })
  }, [view, slide, caught])

  useLayoutEffect(() => {
    const running = playing.current
    const pointer = cursor.current
    const stop = () => {
      for (const each of running.values()) each.stop()
      running.clear()
      pointed.current = null
      hideAgentCursor(pointer)
    }
    const motion = reducedMotion()
    motion.addEventListener("change", stop)
    return () => {
      motion.removeEventListener("change", stop)
      stop()
    }
  }, [still])

  useLayoutEffect(() => {
    const running = playing.current
    const pointer = cursor.current
    const show = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest("[data-canvas-stage]") === null) return
      running.get(slide)?.stop()
      running.delete(slide)
      pointed.current = null
      hideAgentCursor(pointer)
    }
    window.addEventListener("pointerdown", show, true)
    return () => window.removeEventListener("pointerdown", show, true)
  }, [slide])

  return (
    <>
      <div
        ref={layer}
        aria-hidden
        data-agent-arrival=""
        className="pointer-events-none absolute inset-0 overflow-hidden print:hidden"
      />
      <div className="pointer-events-none absolute inset-0 overflow-hidden print:hidden">
        <AgentCursor cursor={cursor} />
      </div>
    </>
  )
}

function AgentCursor({ cursor }: { readonly cursor: RefObject<HTMLDivElement | null> }) {
  return (
    <div
      ref={cursor}
      data-agent-cursor=""
      aria-hidden="true"
      className="group pointer-events-none invisible absolute top-0 left-0 opacity-0 text-ink [transition:opacity_var(--ease-micro),visibility_var(--ease-micro)] data-[target]:visible data-[target]:opacity-100 motion-reduce:invisible print:hidden"
    >
      <span
        data-agent-landing=""
        className="absolute top-0 left-0 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[var(--arrival-trace)] opacity-0"
      />
      <svg
        viewBox="0 0 16 19"
        className="absolute -top-px -left-px h-4.75 w-4 origin-[1px_1px] overflow-visible drop-shadow-sm group-data-[vertical=above]:[transform:rotate(-90deg)] group-data-[side=left]:-scale-x-100"
      >
        <path
          d="M1 1 14 11 8.1 11.9 4.8 17Z"
          fill="var(--arrival-spark)"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
      </svg>
      <span className="absolute top-2.75 left-2.75 w-max max-w-22 truncate rounded-[var(--shape-control)] bg-[var(--arrival-spark)] px-1.5 py-0.5 text-[length:var(--type-caption)] leading-3 font-semibold shadow-sm group-data-[vertical=above]:top-auto group-data-[vertical=above]:bottom-1 group-data-[side=left]:right-2.75 group-data-[side=left]:left-auto" />
    </div>
  )
}

export type StripArrival = {
  readonly view: doom.Doom
  readonly caught: () => doom.Rev
  readonly still: string
}

export function useThumbArrival(list: RefObject<HTMLDivElement | null>, arrival: StripArrival | undefined) {
  const seen = useRef<doom.Doom | null>(null)
  const playing = useRef(new Map<doom.NodeId, { readonly host: HTMLElement; readonly play: Playing }>())

  useLayoutEffect(() => {
    if (arrival === undefined) return
    const before = seen.current
    seen.current = arrival.view
    const hostList = list.current
    if (before === null || hostList === null) return
    const made = agentSlides(before, arrival.view, arrival.caught())
    for (const [id, each] of playing.current)
      if (made.has(id) || !each.host.isConnected || each.host.dataset.thumbArrival !== id) {
        each.play.stop()
        playing.current.delete(id)
      }
    if (made.size === 0 || reducedMotion().matches) return
    const hosts = new Map<doom.NodeId, HTMLElement>()
    for (const node of hostList.querySelectorAll<HTMLElement>("[data-thumb-arrival]")) {
      const id = node.dataset.thumbArrival as doom.NodeId | undefined
      if (id !== undefined) hosts.set(id, node)
    }
    let order = 0
    for (const id of made) {
      const host = hosts.get(id)
      const thumb = host?.parentElement?.querySelector<HTMLElement>("[data-slide-thumb]") ?? null
      if (host === undefined || thumb === null) continue
      const play = playArrival(host, thumb, "thumb", order)
      order += 1
      const entry = { host, play }
      playing.current.set(id, entry)
      void play.ended.then(() => {
        if (playing.current.get(id) === entry) playing.current.delete(id)
      })
    }
  }, [list, arrival?.view, arrival?.caught])

  useLayoutEffect(() => {
    const running = playing.current
    const stop = () => {
      for (const each of running.values()) each.play.stop()
      running.clear()
    }
    const motion = reducedMotion()
    motion.addEventListener("change", stop)
    return () => {
      motion.removeEventListener("change", stop)
      stop()
    }
  }, [arrival?.still])
}
