import { gestureFor } from "@/lib/gestures"
import { useEffect, useRef, useState } from "react"
import type { Props } from "@airdesign/doom"
import { firstShow, showKey, stepShow, type Show, type ShowKey, type ShownDeck } from "@/present/present-steps"
import type { ShownSlide } from "@/present/slide-shows"
import type { LayerPairs } from "@airdesign/render/morph-pairs"
import { composing } from "@/lib/composing"

export type PresentDeck = {
  readonly count: number
  readonly current: number
  readonly shows?: () => readonly ShownSlide[]
  readonly morphOf?: (from: number, to: number) => LayerPairs
  readonly onLand: (index: number) => void
  readonly kept?: boolean
}

type Clock = { readonly since: number | null; readonly banked: number }

export type Present = {
  readonly show: Show | null
  readonly kept: boolean
  readonly controls: boolean
  readonly elapsed: number
  readonly running: boolean
  readonly start: (from: number) => void
  readonly go: (index: number) => void
  readonly step: (key: ShowKey) => void
  readonly wake: () => void
  readonly pause: () => void
  readonly restart: () => void
  readonly hidden: readonly boolean[]
  readonly transitionOf: (index: number) => Props["transition"] | null
  readonly morphOf: (from: number, to: number) => LayerPairs
}

const idle = 2500

function secondsOf(clock: Clock, now: number): number {
  return clock.banked + (clock.since === null ? 0 : (now - clock.since) / 1000)
}

function leaveFullscreen() {
  if (typeof document.exitFullscreen === "function" && document.fullscreenElement !== null)
    void document.exitFullscreen().catch(() => undefined)
}

function enterFullscreen(showing: () => boolean) {
  const root = document.documentElement
  if (typeof root.requestFullscreen !== "function") return
  void root.requestFullscreen().then(
    () => {
      if (!showing()) leaveFullscreen()
    },
    () => undefined,
  )
}

export function usePresent(deck: PresentDeck | null): Present {
  const [show, setShow] = useState<Show | null>(null)
  const [controls, setControls] = useState(false)
  const [clock, setClock] = useState<Clock>({ since: null, banked: 0 })
  const [now, setNow] = useState(0)
  const [slides, setSlides] = useState<readonly ShownSlide[]>([])
  const read = useRef<readonly ShownSlide[]>([])
  const held = useRef<Show | null>(null)
  const latest = useRef(deck)
  const sleep = useRef<ReturnType<typeof setTimeout> | null>(null)
  const full = useRef(false)
  useEffect(() => {
    latest.current = deck
  })

  function place(next: Show | null) {
    held.current = next
    setShow(next)
  }

  function stop(at: number) {
    place(null)
    setControls(false)
    full.current = false
    leaveFullscreen()
    latest.current?.onLand(at)
  }

  function shown(): ShownDeck {
    return { count: latest.current?.count ?? 0, hidden: read.current.map((slide) => slide.hidden) }
  }

  function step(key: ShowKey) {
    const before = held.current
    if (before === null) return
    const after = stepShow(before, key, shown())
    if (after !== null) place(after)
    else if (latest.current?.kept !== true) stop(before.at)
    else if (before.ended) place(stepShow(before, "first", shown()))
  }

  function start(from: number) {
    const count = latest.current?.count ?? 0
    if (count === 0 || held.current !== null) return
    read.current = latest.current?.shows?.() ?? []
    setSlides(read.current)
    const slides = shown()
    const initial = firstShow(Math.min(Math.max(0, from), count - 1))
    place(slides.hidden[initial.at] === true ? stepShow(initial, "next", slides) : initial)
    const started = performance.now()
    setClock({ since: started, banked: 0 })
    setNow(started)
    if (latest.current?.kept !== true) enterFullscreen(() => held.current !== null)
  }

  function wake() {
    setControls(true)
    if (sleep.current !== null) clearTimeout(sleep.current)
    sleep.current = setTimeout(() => setControls(false), idle)
  }

  const presenting = show !== null
  useEffect(() => {
    if (!presenting) return
    function gesture() {
      if (latest.current?.kept === true && !full.current) enterFullscreen(() => held.current !== null)
    }
    function listen(event: KeyboardEvent) {
      gesture()
      if (event.key === "Tab" || composing(event)) return
      if (
        (event.key === "Enter" || event.key === " ") &&
        event.target instanceof HTMLElement &&
        event.target.closest("button") !== null
      )
        return
      event.stopPropagation()
      if (gestureFor(event, "editor") === "actions") {
        event.preventDefault()
        return
      }
      const key = showKey(event)
      if (key === null) return
      event.preventDefault()
      step(key)
    }
    function fullscreen() {
      if (document.fullscreenElement !== null) full.current = true
      else if (full.current && held.current !== null && latest.current?.kept !== true) stop(held.current.at)
    }
    window.addEventListener("keydown", listen, true)
    window.addEventListener("pointerdown", gesture, true)
    document.addEventListener("fullscreenchange", fullscreen)
    return () => {
      window.removeEventListener("keydown", listen, true)
      window.removeEventListener("pointerdown", gesture, true)
      document.removeEventListener("fullscreenchange", fullscreen)
      if (sleep.current !== null) clearTimeout(sleep.current)
    }
  }, [presenting])

  useEffect(() => {
    if (show === null) return
    const delay = read.current[show.at]?.advance
    if (typeof delay !== "number") return
    if (show.ended) {
      step("next")
      return
    }
    const timer = setTimeout(() => step("next"), delay)
    return () => clearTimeout(timer)
  }, [show])

  const ticking = show?.view === "presenter" && clock.since !== null
  useEffect(() => {
    if (!ticking) return
    const tick = setInterval(() => setNow(performance.now()), 1000)
    return () => clearInterval(tick)
  }, [ticking])

  return {
    show,
    kept: deck?.kept === true,
    controls,
    hidden: slides.map((slide) => slide.hidden),
    go: (index) => {
      if (held.current !== null && index >= 0 && index < shown().count)
        place({ ...held.current, at: index, ended: false, typed: "" })
    },
    transitionOf: (index) => slides[index]?.transition ?? null,
    morphOf: (from, to) => latest.current?.morphOf?.(from, to) ?? [],
    elapsed: secondsOf(clock, now),
    running: clock.since !== null,
    start,
    step,
    wake,
    pause: () => {
      const at = performance.now()
      setNow(at)
      setClock((last) => (last.since === null ? { ...last, since: at } : { since: null, banked: secondsOf(last, at) }))
    },
    restart: () => {
      const at = performance.now()
      setNow(at)
      setClock({ since: at, banked: 0 })
    },
  }
}
