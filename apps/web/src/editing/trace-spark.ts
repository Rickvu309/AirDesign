export type Arrival = "made" | "changed" | "slide" | "thumb"

const svgSpace = "http://www.w3.org/2000/svg"
const inOut = "cubic-bezier(0.77, 0, 0.175, 1)"
const out = "cubic-bezier(0.22, 1, 0.36, 1)"
const sweepCurve = "cubic-bezier(0.4, 0, 0.2, 1)"
const glow = 24

export const reducedMotion = (): Pick<MediaQueryList, "matches" | "addEventListener" | "removeEventListener"> =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : { matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }

export const traceSpark = {
  stagger: 80,
  staggerCap: 480,
  outline: {
    made: 520,
    changed: 380,
    slide: 900,
    thumb: 420,
    fadeAt: 640,
    slideFadeAt: 980,
    thumbFadeAt: 460,
    fade: 380,
    thumbFade: 280,
  },
  slideInset: 2,
  thumbInset: 1,
  thumbRadius: 2,
  focus: { at: 300, duration: 420, blur: 18 },
  surface: { at: 300, duration: 420 },
  thumbSurface: { at: 120, duration: 300 },
  sweep: { at: 380, duration: 560 },
  sparks: { at: 420 },
  textPad: 5,
} as const

type Box = { readonly left: number; readonly top: number; readonly width: number; readonly height: number }
type Point = { readonly x: number; readonly y: number }
type CreationStroke = { readonly points: readonly Point[]; readonly duration: number }

const frac = (value: number) => value - Math.floor(value)

function ownedBy(element: HTMLElement, selector: string): HTMLElement[] {
  return [...element.querySelectorAll<HTMLElement>(selector)].filter((each) => each.closest("[data-node]") === element)
}

function paintedBox(element: HTMLElement): DOMRect {
  const lines = ownedBy(element, "[data-line]")
  if (lines.length === 0 || ownedBy(element, "[data-body]").length > 0) return element.getBoundingClientRect()
  const range = document.createRange()
  const rects = lines.flatMap((line) => {
    range.selectNodeContents(line)
    const rect = range.getBoundingClientRect()
    return rect.width > 0 ? [rect] : []
  })
  if (rects.length === 0) return element.getBoundingClientRect()
  const left = Math.min(...rects.map((each) => each.left)) - traceSpark.textPad
  const top = Math.min(...rects.map((each) => each.top)) - traceSpark.textPad
  const right = Math.max(...rects.map((each) => each.right)) + traceSpark.textPad
  const bottom = Math.max(...rects.map((each) => each.bottom)) + traceSpark.textPad
  return new DOMRect(left, top, right - left, bottom - top)
}

function placed(layer: HTMLElement, rect: DOMRect): Box {
  const origin = layer.getBoundingClientRect()
  return { left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height }
}

function outlineOf(box: Box, round: boolean, pad: number, radius?: number): SVGSVGElement {
  const svg = document.createElementNS(svgSpace, "svg")
  svg.setAttribute("width", String(box.width + 2 * pad))
  svg.setAttribute("height", String(box.height + 2 * pad))
  svg.style.cssText = `position:absolute;left:${box.left - pad}px;top:${box.top - pad}px;overflow:visible;filter:drop-shadow(0 0 5px var(--arrival-trace))`
  const line = document.createElementNS(svgSpace, round ? "ellipse" : "rect")
  const sizes: Record<string, number> = round
    ? { cx: pad + box.width / 2, cy: pad + box.height / 2, rx: box.width / 2, ry: box.height / 2 }
    : {
        x: pad,
        y: pad,
        width: box.width,
        height: Math.max(box.height, 1),
        rx: radius ?? Math.min(5, box.height / 2),
      }
  for (const [name, value] of Object.entries(sizes)) line.setAttribute(name, String(value))
  for (const [name, value] of Object.entries({
    fill: "none",
    stroke: "var(--arrival-trace)",
    "stroke-width": "1.5",
    "stroke-linecap": "round",
    pathLength: "1",
    "stroke-dasharray": "1",
  }))
    line.setAttribute(name, value)
  svg.append(line)
  return svg
}

function sweepOf(box: Box, round: boolean): { readonly clip: HTMLElement; readonly bar: HTMLElement } {
  const clip = document.createElement("div")
  clip.style.cssText = `position:absolute;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;overflow:hidden;border-radius:${round ? "50%" : "3px"}`
  const bar = document.createElement("div")
  bar.style.cssText = `position:absolute;inset-block:0;left:0;width:${Math.max(80, box.width * 0.5)}px;background:linear-gradient(90deg,transparent,var(--arrival-sweep),transparent)`
  clip.append(bar)
  return { clip, bar }
}

function sparksOf(
  box: Box,
  seed: number,
  at: number,
): { readonly spark: HTMLElement; readonly play: () => Animation }[] {
  const count = Math.min(6, Math.max(4, Math.round((box.width + box.height) / 120)))
  return Array.from({ length: count }, (_, index) => {
    const turn = (index / count) * Math.PI * 2 + 0.6 * frac(index * 0.618 + seed)
    const reach = 1 / Math.max(Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn)))
    const x = box.left + box.width / 2 + (Math.cos(turn) * reach * box.width) / 2
    const y = box.top + box.height / 2 + (Math.sin(turn) * reach * box.height) / 2
    const size = 2 + frac(index * 0.39 + seed)
    const far = 8 + 8 * frac(index * 0.73 + seed)
    const dx = Math.cos(turn) * far
    const dy = Math.sin(turn) * far - 4
    const spark = document.createElement("div")
    spark.style.cssText = `position:absolute;left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;background:var(--arrival-spark);box-shadow:0 0 6px 1px var(--arrival-spark-glow)`
    const play = () =>
      spark.animate(
        [
          { opacity: 0, transform: "translate(0px, 0px) scale(0.4)" },
          { opacity: 1, transform: `translate(${dx * 0.25}px, ${dy * 0.25}px) scale(1)`, offset: 0.25 },
          { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.3)` },
        ],
        {
          duration: 500 + 300 * frac(index * 0.51 + seed),
          delay: at + 120 * frac(index * 0.29 + seed),
          easing: out,
          fill: "both",
        },
      )
    return { spark, play }
  })
}

export type Playing = { readonly stop: () => void; readonly ended: Promise<void> }

function revealOf(element: HTMLElement, arrival: Arrival, delay: number): Animation | null {
  if (arrival === "changed") return null
  const { opacity, filter } = getComputedStyle(element)
  if (arrival === "made") {
    const rest = filter === "none" ? "" : ` ${filter}`
    return element.animate(
      [
        { opacity: 0, filter: `blur(${traceSpark.focus.blur}px)${rest}` },
        { opacity, filter: `blur(0px)${rest}` },
      ],
      { duration: traceSpark.focus.duration, delay: delay + traceSpark.focus.at, easing: out, fill: "backwards" },
    )
  }
  const timing = arrival === "slide" ? traceSpark.surface : traceSpark.thumbSurface
  return element.animate([{ opacity: 0 }, { opacity }], {
    duration: timing.duration,
    delay: delay + timing.at,
    easing: out,
    fill: "backwards",
  })
}

function outlineFade(arrival: Arrival): { readonly delay: number; readonly duration: number } {
  if (arrival === "slide") return { delay: traceSpark.outline.slideFadeAt, duration: traceSpark.outline.fade }
  if (arrival === "thumb") return { delay: traceSpark.outline.thumbFadeAt, duration: traceSpark.outline.thumbFade }
  return { delay: traceSpark.outline.fadeAt, duration: traceSpark.outline.fade }
}

export function playArrival(
  layer: HTMLElement,
  element: HTMLElement,
  arrival: Arrival,
  order: number,
  screenScale = 1,
): Playing & {
  box: Box
  round: boolean
  strokeFrom: (point: Point, bounds: { clientWidth: number; clientHeight: number }) => CreationStroke | undefined
  meet: (at: number, stroke?: CreationStroke) => void
} {
  const delay = Math.min(order * traceSpark.stagger, traceSpark.staggerCap)
  const round = element.dataset.geometry === "ellipse"
  const rect = arrival === "slide" || arrival === "thumb" ? element.getBoundingClientRect() : paintedBox(element)
  const whole = placed(layer, rect)
  const inset = arrival === "slide" ? traceSpark.slideInset : arrival === "thumb" ? traceSpark.thumbInset : 0
  const box = {
    left: whole.left + inset,
    top: whole.top + inset,
    width: Math.max(whole.width - 2 * inset, 0),
    height: Math.max(whole.height - 2 * inset, 0),
  }
  const group = document.createElement("div")
  if (screenScale !== 1)
    group.style.cssText = `position:absolute;inset:0;transform-origin:0 0;transform:scale(${String(1 / screenScale)})`
  const outline = outlineOf(
    box,
    round,
    arrival === "thumb" ? 0 : glow,
    arrival === "thumb" ? traceSpark.thumbRadius : undefined,
  )
  const sweep = arrival === "thumb" ? null : sweepOf(box, round)
  group.append(outline, ...(sweep === null ? [] : [sweep.clip]))
  const reveal = revealOf(element, arrival, delay)
  const sparks = arrival === "made" ? sparksOf(box, order * 0.37, delay + traceSpark.sparks.at) : []
  group.append(...sparks.map((each) => each.spark))
  layer.append(group)
  const fade = outlineFade(arrival)
  const marks: Animation[] = [
    outline.firstElementChild!.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
      duration: traceSpark.outline[arrival],
      delay,
      easing: inOut,
      fill: "both",
    }),
    outline.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: fade.duration,
      delay: delay + fade.delay,
      easing: "ease",
      fill: "both",
    }),
    ...(sweep === null
      ? []
      : [
          sweep.bar.animate([{ transform: "translateX(-100%)" }, { transform: `translateX(${box.width}px)` }], {
            duration: traceSpark.sweep.duration,
            delay: delay + traceSpark.sweep.at,
            easing: sweepCurve,
            fill: "both",
          }),
        ]),
    ...sparks.map((each) => each.play()),
  ]
  const stop = () => {
    reveal?.cancel()
    for (const mark of marks) mark.cancel()
    group.remove()
  }
  const settled = reveal === null ? marks : [...marks, reveal]
  const ended = Promise.all(settled.map((mark) => mark.finished)).then(stop, stop)
  const strokeFrom = (point: Point, { clientWidth, clientHeight }: { clientWidth: number; clientHeight: number }) => {
    if (arrival !== "made") return
    const line = outline.firstElementChild
    if (!(line instanceof SVGGeometryElement)) return
    const length = line.getTotalLength()
    if (!Number.isFinite(length) || length < 24) return
    const at = (distance: number) => {
      const onLine = line.getPointAtLength(((distance % length) + length) % length)
      return { x: onLine.x + box.left - glow, y: onLine.y + box.top - glow }
    }
    let distance = 0
    let gap = Infinity
    const step = length / 64
    for (let index = 0; index < 64; index++) {
      const candidate = at(index * step)
      const miss = Math.hypot(candidate.x - point.x, candidate.y - point.y)
      if (miss < gap) {
        gap = miss
        distance = index * step
      }
    }
    for (let offset = step / 2; offset >= 0.5; offset /= 2) {
      const edge = distance
      for (const next of [edge - offset, edge + offset]) {
        const candidate = at(next)
        const miss = Math.hypot(candidate.x - point.x, candidate.y - point.y)
        if (miss < gap) {
          gap = miss
          distance = next
        }
      }
    }
    const reach = Math.min(112, length / 4)
    const along = (direction: number) => {
      const points: Point[] = []
      for (let index = 0; index <= 16; index++) {
        const next = at(distance + (direction * reach * index) / 16)
        if (next.x < 0 || next.y < 0 || next.x > clientWidth || next.y > clientHeight) break
        points.push(next)
      }
      return points
    }
    const forward = along(1)
    const backward = along(-1)
    const span = (points: readonly Point[]) => Math.abs((points.at(-1)?.x ?? point.x) - point.x)
    const points =
      forward.length === backward.length
        ? span(forward) >= span(backward)
          ? forward
          : backward
        : forward.length > backward.length
          ? forward
          : backward
    if (points.length < 5) return
    return { points, duration: 120 + (100 * (points.length - 1)) / 16 }
  }
  const meet = (at: number, stroke?: CreationStroke) => {
    if (arrival !== "made" || reveal === null) return
    reveal.effect?.updateTiming({ delay: Math.min(at, delay + traceSpark.focus.at) })
    if (stroke === undefined) return
    const line = outline.firstElementChild
    line?.setAttribute("visibility", "hidden")
    const ink = document.createElementNS(svgSpace, "polyline")
    ink.dataset.creationStroke = ""
    ink.setAttribute(
      "points",
      stroke.points.map(({ x, y }) => `${x - box.left + glow},${y - box.top + glow}`).join(" "),
    )
    ink.setAttribute("fill", "none")
    ink.setAttribute("stroke", "var(--arrival-trace)")
    ink.setAttribute("stroke-width", "2")
    ink.setAttribute("stroke-linecap", "round")
    ink.setAttribute("stroke-linejoin", "round")
    ink.setAttribute("pathLength", "1")
    ink.setAttribute("stroke-dasharray", "1")
    outline.append(ink)
    marks.push(
      ink.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
        delay: at,
        duration: stroke.duration,
        easing: out,
        fill: "both",
      }),
    )
  }
  return { stop, ended, box, round, strokeFrom, meet }
}
