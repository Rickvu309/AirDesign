import { expect, it } from "vitest"
import { flashesIn } from "./flash.js"

const size = { width: 64, height: 36 }
const glances = (lightAt: (shot: number, beat: number, x: number) => number) => {
  const asked: number[] = []
  const glance = (shot: number, beat: number) => {
    asked.push(beat)
    const pixels = new Uint8ClampedArray(size.width * size.height * 4)
    for (let at = 0; at < pixels.length; at += 4) {
      const x = ((at / 4) % size.width) / size.width
      pixels.fill(lightAt(shot, beat, x), at, at + 3)
      pixels[at + 3] = 255
    }
    return pixels
  }
  return { asked, glance }
}
const shot = (id: string, at: number, beats: number, stirs = [{ start: 0, end: beats }]) => ({
  shot: at,
  id,
  beats,
  stirs,
  turns: [] as readonly number[],
})
const pace = { bpm: 120, fps: 30, late: () => false }
const blinks = (times: number) => (beat: number) => (Math.floor(beat * times) % 2 === 0 ? 20 : 240)

it("names the shot and the beats where a large part flashes more than three times a second", () => {
  const { glance } = glances((_, beat, x) => (x < 0.4 && beat >= 4 && beat < 8 ? blinks(5)(beat) : 20))
  const [found, ...more] = flashesIn([shot("quiet", 0, 2, []), shot("loud", 1, 10)], glance, size, pace).found
  expect(more).toEqual([])
  expect(found).toMatchObject({ from: { shot: "loud" }, to: { shot: "loud" } })
  expect(Math.round(found!.count)).toBeGreaterThanOrEqual(5)
  expect(found!.from.beat).toBeCloseTo(4, 0)
  expect(found!.to.beat).toBeCloseTo(8, 0)
})

it("stays quiet at three flashes a second, and on something small", () => {
  const slow = glances((_, beat) => blinks(3)(beat))
  expect(flashesIn([shot("slow", 0, 8)], slow.glance, size, pace).found).toEqual([])
  const small = glances((_, beat, x) => (x < 0.06 ? blinks(6)(beat) : 20))
  expect(flashesIn([shot("small", 0, 8)], small.glance, size, pace).found).toEqual([])
})

it("counts more than three in one part of the picture, such as large words that shake", () => {
  const { glance } = glances((_, beat, x) => (x < 0.2 ? blinks(3.6)(beat) : 20))
  expect(flashesIn([shot("shakes", 0, 8)], glance, size, pace).found).toHaveLength(1)
})

it("counts cuts between shots as well, and nothing across a shot it cannot see", () => {
  const { glance } = glances((at) => (at % 2 === 0 ? 20 : 240))
  const cuts = Array.from({ length: 16 }, (_, at) => shot(`s${String(at)}`, at, 0.25, []))
  expect(flashesIn(cuts, glance, size, pace).found).toHaveLength(1)
  const apart = cuts.map((each) => ({ ...each, shot: each.shot * 3 }))
  expect(flashesIn(apart, glance, size, pace).found).toEqual([])
})

it("draws nothing twice while nothing moves", () => {
  const { asked, glance } = glances(() => 20)
  flashesIn([shot("still", 0, 60, [{ start: 10, end: 11 }])], glance, size, pace)
  expect(asked.length).toBeLessThan(20)
  expect(asked[0]).toBe(0)
  expect(asked.at(-1)).toBeGreaterThanOrEqual(11)
})

it("follows changes that take no time, and names both shots when they run over a cut", () => {
  const { glance } = glances((at, beat) => blinks(5)(at * 4 + beat))
  const turns = Array.from({ length: 20 }, (_, at) => (at + 1) / 5)
  const film = ["one", "two"].map((id, at) => ({ ...shot(id, at, 4, []), turns }))
  expect(flashesIn(film, glance, size, pace).found).toMatchObject([{ from: { shot: "one" }, to: { shot: "two" } }])
})

it("stops when time is up, and says how far it came", () => {
  const { asked, glance } = glances(() => 20)
  const late = () => asked.length >= 30
  const { until } = flashesIn([shot("a", 0, 1), shot("b", 1, 9)], glance, size, { ...pace, late })
  expect(until).toMatchObject({ shot: "b" })
  expect(asked).toHaveLength(30)
})

it("still names a strobe that only the first look had time for", () => {
  const { asked, glance } = glances((_, beat) => blinks(7)(beat))
  const late = (share: number) => share === 1 && asked.length >= 130
  const { found, until } = flashesIn([shot("a", 0, 8)], glance, size, { ...pace, late })
  expect(until).toBeDefined()
  expect(found).toHaveLength(1)
})
