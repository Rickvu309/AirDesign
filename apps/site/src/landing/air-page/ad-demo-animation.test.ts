import { readdirSync, readFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { playAdDemoAnimation } from "./ad-demo-animation"
import {
  type AdLayout,
  adLetters,
  cameraTransform,
  cameraViews,
  campaignAds,
  driftedWall,
  flyingFruit,
  heroCentre,
  sizeAds,
} from "./ad-wall"

type JsdomModule = {
  JSDOM: new (html: string) => { readonly window: Window & typeof globalThis }
}

const jsdomName = "jsdom"
const { JSDOM } = (await import(jsdomName)) as JsdomModule

interface Recorded {
  element: Element
  keyframes: Keyframe[]
  playing: boolean
  cancelled: boolean
  currentTime: number
}

const markup = readFileSync(new URL("./ad-demo.astro", import.meta.url), "utf8")
const partNames = [...new Set(Array.from(markup.matchAll(/data-ad-part="([^"]+)"/g), ([, name]) => String(name)))]
const layouts: readonly AdLayout[] = ["wide", "compact"]
const wallHoldMs = 17600
const veilUpMs = 18020

function fixtureMarkup(): string {
  const repeated = (count: number, name: string) => `<img data-ad-${name}>`.repeat(count)
  const walls = layouts.map(
    (layout) =>
      `<div data-layout="${layout}">${repeated(campaignAds[layout].length, "campaign")}${repeated(sizeAds[layout].length, "size")}</div>`,
  )
  return [
    ...partNames.map((name) => `<p data-ad-part="${name}">Some words here</p>`),
    ...walls,
    repeated(adLetters.length, "letter"),
    repeated(flyingFruit.length, "fruit"),
    `<span data-ad-draft="ask">Ask</span><span data-ad-draft="change">Change</span>`,
  ].join("")
}

async function demoFixture({ reducedMotion = false, compact = false, broken = false } = {}) {
  const { window } = new JSDOM(`<div data-ad-demo>${fixtureMarkup()}</div><button hidden></button>`)
  const { document } = window
  const demo = document.querySelector("[data-ad-demo]")
  const button = document.querySelector("button")
  if (demo === null || button === null) throw new Error("fixture")
  const before = demo.innerHTML
  const recorded: Recorded[] = []
  const decoded: Element[] = []
  const reports: ((isIntersecting: boolean) => void)[] = []
  let resize = () => {}
  const compactQuery = { matches: compact, addEventListener: (_: string, listener: () => void) => (resize = listener) }
  window.Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList
  Object.defineProperty(window.HTMLImageElement.prototype, "decode", {
    value(this: Element) {
      decoded.push(this)
      return broken ? Promise.reject(new Error("no picture")) : Promise.resolve()
    },
  })
  Object.defineProperty(window.Element.prototype, "animate", {
    value(this: Element, keyframes: Keyframe[]) {
      const animation = { element: this, keyframes, playing: true, cancelled: false, currentTime: 0 }
      recorded.push(animation)
      return Object.assign(animation, {
        pause: () => (animation.playing = false),
        play: () => (animation.playing = true),
        cancel: () => (animation.cancelled = true),
      })
    },
  })
  Object.defineProperty(document, "fonts", { value: { ready: Promise.resolve() } })
  vi.stubGlobal("document", document)
  vi.stubGlobal("getComputedStyle", window.getComputedStyle.bind(window))
  vi.stubGlobal("matchMedia", (query: string) =>
    query.includes("reduced-motion") ? { matches: reducedMotion } : compactQuery,
  )
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        reports.push((isIntersecting) => callback([{ isIntersecting }]))
      }
      observe() {}
      disconnect() {}
    },
  )
  const ready = playAdDemoAnimation(demo, button)
  return {
    demo,
    before,
    button,
    recorded,
    decoded,
    ready,
    report: (isIntersecting: boolean) => reports.at(-1)?.(isIntersecting),
    narrow: () => {
      compactQuery.matches = true
      resize()
    },
  }
}

async function drawnDemo(options?: { compact?: boolean; broken?: boolean }) {
  const demo = await demoFixture(options)
  demo.report(true)
  await demo.ready
  return demo
}

function atMs(frames: readonly Keyframe[], property: string, ms: number): string | undefined {
  const share = ms / 18550
  const held = frames.filter((frame) => frame[property] !== undefined && Number(frame.offset) <= share).at(-1)
  return held === undefined ? undefined : String(held[property])
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("playAdDemoAnimation", () => {
  it("leaves the finished wall of ads as it is under reduced motion", async () => {
    const { demo, before, button, recorded, ready } = await demoFixture({ reducedMotion: true })
    await ready
    expect(recorded).toEqual([])
    expect(demo.innerHTML).toBe(before)
    expect(button.hidden).toBe(true)
  })

  it("waits until the visitor comes near, then has every picture before it draws", async () => {
    const { demo, recorded, decoded, ready, report } = await demoFixture()
    report(false)
    await Promise.resolve()
    expect(decoded).toEqual([])
    report(true)
    await ready
    expect(decoded).toHaveLength(demo.querySelectorAll("img").length)
    expect(recorded.length).toBeGreaterThan(0)
    expect(recorded.some(({ playing }) => playing)).toBe(false)
  })

  it.each(layouts)("moves every part of the %s demo", async (layout) => {
    const { demo, recorded } = await drawnDemo({ compact: layout === "compact" })
    const moved = new Set(recorded.map(({ element }) => element))
    const still = [...demo.querySelectorAll("[data-ad-part]")]
      .filter((part) => !moved.has(part) && ![...part.children].some((child) => moved.has(child)))
      .map((part) => part.getAttribute("data-ad-part"))
    expect(still).toEqual(layout === "wide" ? ["thread"] : [])
    for (const kind of ["campaign", "size"])
      for (const picture of demo.querySelectorAll(`[data-layout="${layout}"] [data-ad-${kind}]`))
        expect(moved.has(picture)).toBe(true)
  })

  it.each(layouts)("loops the %s demo without a jump", async (layout) => {
    const { recorded } = await drawnDemo({ compact: layout === "compact" })
    for (const { keyframes } of recorded) {
      const offsets = keyframes.map(({ offset }) => Number(offset))
      expect(offsets).toEqual([...offsets].sort((a, b) => a - b))
      expect(offsets.at(-1)).toBe(1)
      const { easing: _first, ...first } = keyframes[0] ?? {}
      const { easing: _last, ...last } = keyframes.at(-1) ?? {}
      expect({ ...last, offset: 0 }).toEqual(first)
    }
  })

  it.each(layouts)("ends the %s demo on the wall that a still page shows", async (layout) => {
    const { demo, recorded } = await drawnDemo({ compact: layout === "compact" })
    const framesOf = (selector: string, property: string) =>
      recorded.filter(({ element, keyframes }) => element.matches(selector) && keyframes[0]?.[property] !== undefined)
    const world = framesOf('[data-ad-part="world"]', "transform")[0]
    expect(atMs(world?.keyframes ?? [], "transform", wallHoldMs)).toBe(cameraTransform(cameraViews[layout].wall))
    for (const kind of ["campaign", "size"]) {
      const pictures = framesOf(`[data-layout="${layout}"] [data-ad-${kind}]`, "opacity")
      expect(pictures).toHaveLength(demo.querySelectorAll(`[data-layout="${layout}"] [data-ad-${kind}]`).length)
      for (const { keyframes } of pictures) expect(atMs(keyframes, "opacity", wallHoldMs)).toBe("1")
    }
    for (const part of ["chat", "photo", "cursor", "scan"]) {
      const last = framesOf(`[data-ad-part="${part}"]`, "opacity")[0]?.keyframes ?? []
      const gone = atMs(last, "opacity", wallHoldMs) === "0" || atMs(last, "clipPath", wallHoldMs)?.includes("100%")
      expect(gone, part).toBe(true)
    }
    const drift = framesOf('[data-ad-part="drift"]', "transform")[0]
    expect(atMs(drift?.keyframes ?? [], "transform", wallHoldMs)).toBe(driftedWall)
    const veil = framesOf('[data-ad-part="veil"]', "opacity")[0]
    expect(atMs(veil?.keyframes ?? [], "opacity", wallHoldMs)).toBe("0")
    expect(atMs(veil?.keyframes ?? [], "opacity", veilUpMs)).toBe("1")
  })

  it("starts from the wall the visitor already sees", async () => {
    const { recorded } = await drawnDemo()
    expect(new Set(recorded.map(({ currentTime }) => currentTime))).toEqual(new Set([wallHoldMs]))
  })

  it("keeps the still wall when a picture does not load", async () => {
    const { button, recorded } = await drawnDemo({ broken: true })
    expect(recorded).toEqual([])
    expect(button.hidden).toBe(true)
  })

  it("moves only what the browser can move without laying the page out again", async () => {
    const { recorded } = await drawnDemo()
    const moved = new Set(recorded.flatMap(({ keyframes }) => keyframes.flatMap(Object.keys)))
    expect([...moved].sort()).toEqual(["clipPath", "easing", "offset", "opacity", "transform"])
  })

  it("plays in view, stops out of view and while paused", async () => {
    const { button, recorded, report } = await drawnDemo()
    const playing = () => recorded.every((animation) => animation.playing)
    report(true)
    expect(playing()).toBe(true)
    report(false)
    expect(recorded.some((animation) => animation.playing)).toBe(false)
    report(true)
    button.click()
    expect(button.getAttribute("aria-pressed")).toBe("true")
    expect(recorded.some((animation) => animation.playing)).toBe(false)
    button.click()
    expect(playing()).toBe(true)
  })

  it.each([false, true])(
    "draws the phone's demo at the same moment when the window turns narrow, paused %s",
    async (paused) => {
      const { button, demo, recorded, report, narrow } = await drawnDemo()
      report(true)
      if (paused) button.click()
      const wide = [...recorded]
      for (const animation of wide) animation.currentTime = 14000
      narrow()
      expect(wide.every(({ cancelled }) => cancelled)).toBe(true)
      const compact = recorded.slice(wide.length)
      expect(compact.every(({ playing }) => playing === !paused)).toBe(true)
      expect(new Set(compact.map(({ currentTime }) => currentTime))).toEqual(new Set([14000]))
      const ad = demo.querySelector('[data-layout="compact"] [data-ad-campaign]')
      expect(compact.some(({ element }) => element === ad)).toBe(true)
    },
  )
})

describe("the wall of ads", () => {
  const files = readdirSync(new URL("./art/", import.meta.url)).map((file) => file.replace(".webp", ""))

  it("names a picture that exists for every ad, letter and fruit, and holds no other", () => {
    const placed = layouts.flatMap((layout) => [...campaignAds[layout], ...sizeAds[layout]])
    const written = Array.from(markup.matchAll(/adArt\("([^"]+)"\)/g), ([, name]) => String(name))
    const used = new Set([...placed, ...adLetters, ...flyingFruit].map(({ name }) => name).concat(written))
    expect([...used].sort()).toEqual(files.sort())
  })

  it.each(layouts)("keeps the %s ads clear of each other", (layout) => {
    const hero = { name: "hero", x: 0, y: 0, w: heroCentre.x * 2, h: 675 }
    const ads = [hero, ...sizeAds[layout], ...campaignAds[layout]]
    const over = ads.flatMap((a, index) =>
      ads
        .slice(index + 1)
        .filter((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
        .map((b) => `${a.name} over ${b.name}`),
    )
    expect(over).toEqual([])
  })
})
