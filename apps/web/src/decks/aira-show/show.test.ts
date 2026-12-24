import { beforeAll, expect, it, vi } from "vitest"
import { homeCopy } from "@/copy/home-copy"
import { productCopy } from "@/copy/product-copy"
import { poseAt } from "./character"
import { drawShow, showEnds } from "./show"
import { createShowHands } from "./show-hands"
import { buildStage, middle, type Pen } from "./stage"

const inks = {
  paper: "paper",
  ink: "ink",
  blue: "blue",
  hands: "hands",
  soft: "soft",
  crowd: "crowd",
  coral: "coral",
  glow: "glow",
  guide: "guide",
  shade: "shade",
}

function recorder() {
  const words: string[] = []
  const own: Record<string, unknown> = {
    font: "",
    measureText(text: string) {
      const size = Number(/(\d+)px/.exec(String(own["font"]))?.[1] ?? 0)
      const width = text.length * size * 0.56
      return {
        width,
        actualBoundingBoxLeft: -2,
        actualBoundingBoxRight: width - 2,
        actualBoundingBoxAscent: size * 0.72,
        actualBoundingBoxDescent: 0,
      }
    },
    fillText: (text: string) => words.push(text),
  }
  const pen = new Proxy(own, { get: (target, name) => Reflect.get(target, name) ?? (() => undefined) })
  return { pen: pen as unknown as Pen, words }
}

const stage = buildStage(recorder().pen, { font: "Inter", inks, floor: 556, home: { x: middle, y: 380, size: 2.9 } })

function wordsAt(time: number) {
  const { pen, words } = recorder()
  drawShow(pen, stage, time, createShowHands())
  return words.toSorted().join("")
}

const sorted = (words: string) => [...words.replaceAll(" ", "")].toSorted().join("")

beforeAll(() => {
  vi.stubGlobal("Path2D", class {})
})

it("opens on the page's own headline and rests on the new one", () => {
  const { opening, closing, answer } = homeCopy.headlineShow
  expect(wordsAt(0)).toBe(sorted(productCopy.storyHeadline))
  expect(wordsAt(showEnds)).toBe(sorted(`${opening}${closing}${answer}`))
})

it("moves Aira without a jump from the first frame to the last", () => {
  const frames = Array.from({ length: showEnds * 120 + 1 }, (_, frame) => frame / 120)
  const jumps = frames.slice(1).filter((time, index) => {
    const pointsAt = (when: number) => {
      const { legs, star } = poseAt(stage, when)
      return [star, ...legs.flatMap(({ hip, foot }) => [hip, foot])]
    }
    const before = pointsAt(frames[index] ?? 0)
    return pointsAt(time).some(
      ({ x, y }, point) => Math.hypot(x - (before[point]?.x ?? 0), y - (before[point]?.y ?? 0)) > 24,
    )
  })
  expect(jumps).toEqual([])
})

it("starts Aira on the icon's own place", () => {
  const { size, star, legs } = poseAt(stage, 0)
  expect(size).toBe(2.9)
  expect(star.x).toBe(middle)
  expect(legs.map(({ foot }) => foot.y)).toEqual([380 + 9.45 * 2.9, 380 + 9.45 * 2.9])
})

it("draws every frame of the show", () => {
  for (let time = 0; time <= showEnds; time += 1 / 30) expect(() => wordsAt(time)).not.toThrow()
})

function handsPlayed(frames: number) {
  const hands = createShowHands()
  const { pen } = recorder()
  const places: { x: number; y: number }[][] = []
  pen.translate = (x, y) => places.at(-1)?.push({ x, y })
  for (let frame = 0; frame <= showEnds * frames; frame++) {
    const time = frame / frames
    hands.follow(poseAt(stage, time), time)
    places.push([])
    hands.drawBehind(pen, "hands")
    hands.drawInFront(pen, "hands")
  }
  return places
}

it("keeps two hands within reach of Aira in every frame", () => {
  const lost = handsPlayed(60).filter((places, frame) => {
    const { star, size } = poseAt(stage, frame / 60)
    return places.length !== 2 || places.some(({ x, y }) => Math.hypot(x - star.x, y - star.y) > 17 * size)
  })
  expect(lost).toEqual([])
})

it("rests the hands on the icon's own hands", () => {
  const [left, right] = handsPlayed(60).at(-1) ?? []
  const { star, size } = poseAt(stage, showEnds)
  expect((left!.x - star.x) / size).toBeCloseTo(-8.3, 1)
  expect((right!.x - star.x) / size).toBeCloseTo(8.4, 1)
})
