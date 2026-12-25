import { playWhileInView } from "../demo-playback/play-while-in-view"
import {
  type AdLayout,
  type AdPicture,
  type CameraView,
  cameraTransform,
  cameraViews,
  campaignAds,
  driftedWall,
  flyingFruit,
  heroCentre,
  sizeAds,
} from "./ad-wall"

type Look = { readonly [property: string]: string | number }

interface Move {
  startMs: number
  durationMs: number
  to: Look
  easing?: string
}

interface Point {
  x: number
  y: number
}

const askTypingMs = { from: 1100, to: 3000 }
const askSentMs = 3450
const answerMs = 3850
const wordGapMs = 60
const cutMs = 4350
const cutDurationMs = 950
const burstMs = cutMs + cutDurationMs
const lettersMs = burstMs + 160
const letterGapMs = 90
const wordsMs = burstMs + 780
const finishedMs = wordsMs + 600
const changeTypingMs = { from: 8000, to: 8700 }
const changeSentMs = 9100
const sizesMs = 9700
const sizeGapMs = 80
const wallMs = 12400
const veilMs = 17600
const restartMs = 18050
const loopMs = 18550

const nodMs = 500
const pressMs = 340
const prepareAhead = "800px 0px"

const curves = {
  camera: "cubic-bezier(0.72, 0, 0.12, 1)",
  cut: "cubic-bezier(0.6, 0, 0.3, 1)",
  settle: "cubic-bezier(0.2, 0.9, 0.25, 1)",
  spring: "cubic-bezier(0.16, 1.28, 0.34, 1)",
  drift: "cubic-bezier(0.3, 0, 0.5, 1)",
  fling: "cubic-bezier(0.12, 0.7, 0.3, 1)",
  out: "cubic-bezier(0.22, 1, 0.36, 1)",
  jump: "step-end",
}

const cursorSpots: Record<AdLayout, Record<"start" | "field" | "send" | "away", Point>> = {
  wide: {
    start: { x: 330, y: 520 },
    field: { x: 250, y: 608 },
    send: { x: 408, y: 608 },
    away: { x: 330, y: 760 },
  },
  compact: {
    start: { x: 250, y: 480 },
    field: { x: 150, y: 546 },
    send: { x: 314, y: 546 },
    away: { x: 250, y: 640 },
  },
}

function loopFrames(from: Look, moves: readonly Move[]): Keyframe[] {
  let now = from
  const frames: Keyframe[] = [{ ...from, offset: 0 }]
  for (const { startMs, durationMs, to, easing = curves.out } of moves) {
    frames.push({ ...now, offset: startMs / loopMs, easing })
    now = { ...now, ...to }
    frames.push({ ...now, offset: (startMs + durationMs) / loopMs })
  }
  const endMs = Math.max(0, ...moves.map(({ startMs, durationMs }) => startMs + durationMs))
  if (endMs < restartMs) {
    frames.push({ ...now, offset: restartMs / loopMs, easing: curves.jump }, { ...from, offset: restartMs / loopMs })
  }
  return [...frames, { ...from, offset: 1 }]
}

function animate(element: Element | null, from: Look, ...moves: Move[]): Animation[] {
  if (element === null) return []
  const animation = element.animate(loopFrames(from, moves), { duration: loopMs, iterations: Infinity })
  animation.pause()
  return [animation]
}

function shown(startMs: number, durationMs = 200): Move {
  return { startMs, durationMs, to: { opacity: 1 } }
}

function hidden(startMs: number, durationMs = 0): Move {
  return { startMs, durationMs, to: { opacity: 0 } }
}

function animateCamera(part: Part, layout: AdLayout): Animation[] {
  const views = cameraViews[layout]
  const move = (startMs: number, durationMs: number, view: CameraView): Move => ({
    startMs,
    durationMs,
    to: { transform: cameraTransform(view) },
    easing: curves.camera,
  })
  return [
    ...animate(
      part("world"),
      { transform: cameraTransform(views.page) },
      move(burstMs, 1100, views.near),
      move(finishedMs + 600, 700, views.page),
      move(sizesMs, 1350, views.sizes),
      move(wallMs, 1350, views.wall),
    ),
    ...animate(part("glow"), { opacity: 0 }, shown(burstMs, 700)),
    ...animate(
      part("drift"),
      { transform: "translate(0px, 0px)" },
      {
        startMs: wallMs,
        durationMs: veilMs - wallMs,
        to: { transform: driftedWall },
        easing: curves.drift,
      },
    ),
  ]
}

function animateFruit(element: Element | null, from: string, to: string, delayMs: number): Animation[] {
  const startMs = burstMs + delayMs
  return [
    ...animate(element, { opacity: 0 }, shown(startMs, 160)),
    ...animate(
      element,
      { transform: from },
      { startMs, durationMs: 950, to: { transform: to }, easing: curves.spring },
    ),
  ]
}

type Part = (name: string) => HTMLElement | null

function animatePoster(demo: Element, part: Part): Animation[] {
  return [
    ...animate(
      part("photo"),
      { opacity: 1, clipPath: "inset(0% 0% 0% 0%)" },
      { startMs: cutMs, durationMs: cutDurationMs, to: { clipPath: "inset(100% 0% 0% 0%)" }, easing: curves.cut },
    ),
    ...animate(
      part("scan"),
      { opacity: 0, transform: "translateY(0px)" },
      shown(cutMs, 1),
      {
        startMs: cutMs + 1,
        durationMs: cutDurationMs - 1,
        to: { transform: "translateY(740px)" },
        easing: curves.cut,
      },
      hidden(burstMs),
    ),
    ...animate(
      part("bottle"),
      { opacity: 0, transform: "scale(1.09)" },
      shown(cutMs, 1),
      { startMs: burstMs, durationMs: 180, to: { transform: "scale(0.94, 1)" } },
      { startMs: burstMs + 180, durationMs: 220, to: { transform: "scale(1.05)" } },
      { startMs: burstMs + 400, durationMs: 400, to: { transform: "scale(1)" } },
    ),
    ...Array.from(demo.querySelectorAll("[data-ad-letter]"), (letter, index) =>
      animate(
        letter,
        { opacity: 1, transform: "translateY(620px)" },
        {
          startMs: lettersMs + index * letterGapMs,
          durationMs: 620,
          to: { transform: "translateY(0px)" },
          easing: curves.spring,
        },
      ),
    ).flat(),
    ...animateFruit(
      part("pine"),
      "translate(230px, 330px) rotate(-120deg) scale(0.2)",
      "translate(0px, 0px) rotate(-38deg) scale(1)",
      0,
    ),
    ...animateFruit(
      part("lime-back"),
      "translate(-230px, 330px) rotate(-160deg) scale(0.2)",
      "translate(0px, 0px) rotate(20deg) scale(1)",
      50,
    ),
    ...animateFruit(
      part("half"),
      "translate(200px, -170px) rotate(130deg) scale(0.2)",
      "translate(0px, 0px) rotate(-14deg) scale(1)",
      100,
    ),
    ...animateFruit(
      part("lime"),
      "translate(-140px, -200px) rotate(-220deg) scale(0.2)",
      "translate(0px, 0px) rotate(-20deg) scale(1)",
      140,
    ),
    ...animate(
      part("words"),
      { opacity: 0, transform: "translateY(16px)" },
      {
        startMs: wordsMs,
        durationMs: 500,
        to: { opacity: 1, transform: "translateY(0px)" },
        easing: curves.settle,
      },
    ),
    ...animate(part("finished"), { opacity: 0 }, shown(finishedMs, 300)),
    ...Array.from(demo.querySelectorAll("[data-ad-fruit]"), (fruit, index) => {
      const path = flyingFruit[index]
      if (path === undefined) return []
      const startMs = burstMs + index * 18
      const to = `translate(${path.x}px, ${path.y}px) rotate(${path.turn}deg) scale(${path.scale})`
      return [
        ...animate(fruit, { opacity: 0 }, shown(startMs, 100), hidden(startMs + 700, 420)),
        ...animate(
          fruit,
          { transform: "translate(0px, 0px) rotate(0deg) scale(0.3)" },
          {
            startMs,
            durationMs: 1120,
            to: { transform: to },
            easing: curves.fling,
          },
        ),
      ]
    }).flat(),
  ]
}

function picturesOf(demo: Element, layout: AdLayout, kind: "campaign" | "size", ads: readonly AdPicture[]) {
  const elements = demo.querySelectorAll(`[data-layout="${layout}"] [data-ad-${kind}]`)
  return ads.map((ad, index) => ({ ad, element: elements[index] ?? null }))
}

function animateWall(demo: Element, layout: AdLayout): Animation[] {
  const { x, y } = cameraViews[layout].wall
  return [
    ...picturesOf(demo, layout, "size", sizeAds[layout]).flatMap(({ ad, element }, index) => {
      const startMs = sizesMs + 250 + index * sizeGapMs
      const away = `translate(${heroCentre.x - ad.x - ad.w / 2}px, ${heroCentre.y - ad.y - ad.h / 2}px) scale(0.3)`
      return [
        ...animate(element, { opacity: 0 }, shown(startMs, 160)),
        ...animate(
          element,
          { transform: away },
          {
            startMs,
            durationMs: 950,
            to: { transform: "translate(0px, 0px) scale(1)" },
            easing: curves.settle,
          },
        ),
      ]
    }),
    ...picturesOf(demo, layout, "campaign", campaignAds[layout]).flatMap(({ ad, element }) => {
      const farMs = Math.round(Math.hypot(ad.x + ad.w / 2 - x, ad.y + ad.h / 2 - y) / 4)
      return animate(
        element,
        { opacity: 0, transform: "scale(0.7)" },
        { startMs: wallMs + farMs, durationMs: 800, to: { opacity: 1, transform: "scale(1)" }, easing: curves.settle },
      )
    }),
  ]
}

function split(element: HTMLElement, pieces: readonly string[]): HTMLSpanElement[] {
  const spans = pieces.map((piece) => {
    const span = document.createElement("span")
    span.textContent = piece
    return span
  })
  element.replaceChildren(...spans)
  return spans
}

function animateTyping(demo: Element, name: string, typing: { from: number; to: number }, sentMs: number) {
  const draft = demo.querySelector<HTMLElement>(`[data-ad-draft="${name}"]`)
  if (draft === null) return { animations: [], caret: [] }
  const spans = split(draft, Array.from(draft.textContent ?? ""))
  const typedMs = (index: number) => typing.from + ((index + 1) * (typing.to - typing.from)) / spans.length
  return {
    animations: [
      ...animate(draft, { opacity: 1 }, hidden(sentMs), shown(restartMs - 2, 1)),
      ...spans.flatMap((span, index) => animate(span, { opacity: 0 }, shown(typedMs(index), 0))),
    ],
    caret: [
      {
        startMs: typing.from - 200,
        durationMs: 0,
        to: { opacity: 1, transform: `translate(0px, ${draft.offsetTop}px)` },
      },
      ...spans.map((span, index): Move => ({
        startMs: typedMs(index),
        durationMs: 0,
        to: { transform: `translate(${span.offsetLeft + span.offsetWidth}px, ${draft.offsetTop + span.offsetTop}px)` },
      })),
      hidden(sentMs),
    ],
  }
}

function rise(element: Element | null, startMs: number): Animation[] {
  return animate(
    element,
    { opacity: 0, transform: "translateY(10px)" },
    { startMs, durationMs: 300, to: { opacity: 1, transform: "translateY(0px)" } },
  )
}

function animateThread(part: Part, layout: AdLayout): Animation[] {
  const lines = [
    { element: part("ask"), startMs: askSentMs },
    { element: part("answer"), startMs: answerMs },
    { element: part("change"), startMs: changeSentMs },
  ]
  const below = lines.map(({ element }) => {
    if (element === null) return 0
    return element.offsetHeight + Number.parseFloat(getComputedStyle(element).marginBottom || "0")
  })
  const rest = (from: number) => below.slice(from).reduce((total, height) => total + height, 0)
  const answer = part("answer")
  const words = answer === null ? [] : split(answer, (answer.textContent ?? "").split(/(?<= )/))
  return [
    ...rise(part("ask"), askSentMs),
    ...rise(part("change"), changeSentMs),
    ...words.flatMap((word, index) => animate(word, { opacity: 0 }, shown(answerMs + index * wordGapMs))),
    ...(layout === "wide"
      ? []
      : animate(
          part("thread"),
          { transform: `translateY(${rest(0)}px)` },
          ...lines.map(({ startMs }, index): Move => ({
            startMs,
            durationMs: 300,
            to: { transform: `translateY(${rest(index + 1)}px)` },
          })),
        )),
  ]
}

function animateChat(demo: Element, part: Part, layout: AdLayout): Animation[] {
  const ask = animateTyping(demo, "ask", askTypingMs, askSentMs)
  const change = animateTyping(demo, "change", changeTypingMs, changeSentMs)
  const nods = (fromMs: number, toMs: number): Move[] => {
    const count = Math.floor((toMs - fromMs) / nodMs)
    return Array.from({ length: count + 1 }, (_, index): Move => ({
      startMs: fromMs + index * nodMs,
      durationMs: nodMs,
      to: { transform: `rotate(${index === count ? 0 : index % 2 === 0 ? 6 : -6}deg)` },
      easing: "ease-in-out",
    }))
  }
  return [
    ...animate(
      part("chat"),
      { opacity: 1, transform: "translate(0px, 0px)" },
      {
        startMs: sizesMs,
        durationMs: 700,
        to: { opacity: 0, transform: layout === "wide" ? "translate(-520px, 0px)" : "translate(0px, 240px)" },
        easing: curves.cut,
      },
    ),
    ...animate(
      part("aira"),
      { transform: "rotate(0deg)" },
      ...nods(askSentMs, wordsMs),
      ...nods(changeSentMs, sizesMs),
    ),
    ...animate(
      part("hint"),
      { opacity: 1 },
      hidden(askTypingMs.from - 200, 100),
      shown(askSentMs + 100),
      hidden(changeTypingMs.from - 200, 100),
      shown(changeSentMs + 100),
    ),
    ...animate(part("focus"), { opacity: 0 }, shown(changeTypingMs.from - 200, 160), hidden(changeSentMs, 160)),
    ...animate(
      part("ready"),
      { opacity: 0 },
      shown(askTypingMs.from, 160),
      hidden(askSentMs, 160),
      shown(changeTypingMs.from, 160),
      hidden(changeSentMs, 160),
    ),
    ...animate(
      part("tall"),
      { opacity: 0, transform: "translateY(16px)" },
      { startMs: askTypingMs.from - 200, durationMs: 220, to: { opacity: 1, transform: "translateY(0px)" } },
      { startMs: askSentMs, durationMs: 200, to: { opacity: 0, transform: "translateY(16px)" } },
    ),
    ...animate(part("caret"), { opacity: 0, transform: "translate(0px, 0px)" }, ...ask.caret, ...change.caret),
    ...ask.animations,
    ...change.animations,
    ...animateThread(part, layout),
  ]
}

function animateCursor(part: Part, layout: AdLayout): Animation[] {
  const spots = cursorSpots[layout]
  const spot = ({ x, y }: Point) => `translate(${x - 4}px, ${y - 4}px)`
  const go = (arriveMs: number, durationMs: number, to: Point): Move => ({
    startMs: arriveMs - durationMs,
    durationMs,
    to: { transform: spot(to) },
    easing: curves.camera,
  })
  const press = (startMs: number): Move[] => [
    { startMs, durationMs: 80, to: { transform: "scale(0.9)" } },
    { startMs: startMs + 80, durationMs: pressMs - 80, to: { transform: "scale(1)" } },
  ]
  const presses = [askTypingMs.from - 220, askSentMs - 60, changeTypingMs.from - 220, changeSentMs - 60].flatMap(press)
  return [
    ...animate(
      part("cursor"),
      { opacity: 1, transform: spot(spots.start) },
      go(askTypingMs.from - 260, 600, spots.field),
      go(askSentMs - 100, 320, spots.send),
      go(answerMs + 500, 600, spots.start),
      go(changeTypingMs.from - 260, 600, spots.field),
      go(changeSentMs - 100, 300, spots.send),
      go(sizesMs + 300, 600, spots.away),
      hidden(sizesMs + 300, 1),
    ),
    ...animate(part("press"), { transform: "scale(1)" }, ...presses),
    ...animate(part("send"), { transform: "scale(1)" }, ...press(askSentMs - 60), ...press(changeSentMs - 60)),
  ]
}

function animateLayout(demo: Element, layout: AdLayout): Animation[] {
  const part: Part = (name) => demo.querySelector<HTMLElement>(`[data-ad-part="${name}"]`)
  return [
    ...animateCamera(part, layout),
    ...animatePoster(demo, part),
    ...animateWall(demo, layout),
    ...animateChat(demo, part, layout),
    ...animateCursor(part, layout),
    ...animate(part("veil"), { opacity: 0 }, shown(veilMs, 400), hidden(restartMs + 80, 380)),
  ]
}

function whenNear(element: Element): Promise<void> {
  return new Promise((resolve) => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting !== true) return
        observer.disconnect()
        resolve()
      },
      { rootMargin: prepareAhead },
    )
    observer.observe(element)
  })
}

async function loadPictures(demo: Element): Promise<void> {
  const pictures = Array.from(demo.querySelectorAll("img")).filter((picture) => picture.getClientRects().length > 0)
  for (const picture of pictures) picture.loading = "eager"
  await Promise.all(pictures.map((picture) => picture.decode()))
}

export async function playAdDemoAnimation(demo: Element, pauseButton: HTMLButtonElement | null): Promise<void> {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
  await whenNear(demo)
  try {
    await Promise.all([document.fonts.ready, loadPictures(demo)])
  } catch {
    return
  }
  const compact = matchMedia("(max-width: 639px)")
  const draw = () => animateLayout(demo, compact.matches ? "compact" : "wide")
  const animations = draw()
  for (const animation of animations) animation.currentTime = veilMs
  const swap = playWhileInView(demo, pauseButton, animations)
  compact.addEventListener("change", () => swap(draw()))
}
