import { expect, it } from "vitest"
import { loudness, rate } from "./level.js"
import { cutOf, startIn } from "./song.js"

const rest = async () => undefined
const beat = Math.round(rate / 2)

function played(parts: readonly { readonly seconds: number; readonly loud: number }[], root = 57) {
  const samples = new Float32Array(Math.round(parts.reduce((sum, { seconds }) => sum + seconds, 0) * rate))
  let from = 0
  for (const { seconds, loud } of parts) {
    const end = Math.round(seconds * rate)
    for (let index = 0; index < end; index++) {
      const [at, bar] = [from + index, Math.floor((from + index) / (4 * beat)) % 4]
      const notes = [0, 5, 7, 0][bar]!
      const chord = [0, 4, 7].reduce(
        (sum, up) => sum + Math.sin((at / rate) * 2 * Math.PI * 440 * 2 ** ((root + notes + up - 69) / 12)),
        0,
      )
      samples[at] = loud * chord * (0.25 + 0.75 * Math.exp(-(at % beat) / 5000))
    }
    from += end
  }
  return [samples, samples] as const
}
const top = (samples: Float32Array, from: number, to: number) =>
  samples
    .subarray(Math.round(from * rate), Math.round(to * rate))
    .reduce((most, value) => Math.max(most, Math.abs(value)), 0)
const song = (from?: number) => ({ media: "", gain: 1, ...(from === undefined ? {} : { from }) })

it("starts where the song opens up, on a beat, and at its first sound when nothing opens up", async () => {
  const opening = played([
    { seconds: 2, loud: 0 },
    { seconds: 10, loud: 0.02 },
    { seconds: 30, loud: 0.2 },
    { seconds: 10, loud: 0.02 },
  ])
  expect(await startIn(opening, 15, rest)).toBeCloseTo(12, 1)
  const even = played([
    { seconds: 2, loud: 0 },
    { seconds: 40, loud: 0.2 },
  ])
  expect(await startIn(even, 15, rest)).toBeCloseTo(2, 1)
})

it("is as long as the video, as loud as our own music, and ends with the picture", async () => {
  const [left, right] = (await cutOf(played([{ seconds: 40, loud: 0.02 }]), song(20), 15, rest)).pair
  expect(left).toHaveLength(15 * rate)
  expect(Math.abs(loudness(left, right).all + 20)).toBeLessThan(0.5)
  expect(top(left, 14.98, 15)).toBeLessThan(0.02 * top(left, 5, 6))
  expect(top(left, 13, 13.5)).toBeGreaterThan(0.8 * top(left, 5, 5.5))
})

it("plays a short jingle once, and moves the start back when too little is left after it", async () => {
  const [short] = (await cutOf(played([{ seconds: 5, loud: 0.2 }]), song(), 15, rest)).pair
  expect(top(short, 0, 1)).toBeGreaterThan(0.1)
  expect(top(short, 4.99, 5)).toBeLessThan(0.02)
  expect(top(short, 5, 15)).toBe(0)
  const whole = played([{ seconds: 20, loud: 0.2 }])
  const [late] = (await cutOf(whole, song(18), 15, rest)).pair
  const [wanted] = (await cutOf(whole, song(5), 15, rest)).pair
  expect(late).toEqual(wanted)
})

it("plays a song from its first sound once the video is as long as the song", async () => {
  const whole = played([
    { seconds: 1, loud: 0 },
    { seconds: 20, loud: 0.2 },
  ])
  for (const seconds of [21, 30]) {
    const [left] = (await cutOf(whole, song(12), seconds, rest)).pair
    expect(top(left, 0, 0.5), String(seconds)).toBeGreaterThan(0.1)
    expect(top(left, 19, 19.5), String(seconds)).toBeGreaterThan(0.05)
  }
})

it.each([
  [57, 9],
  [60, 0],
  [65, 5],
])("hears the key of a song in %d, so that landings ring with it", async (root, key) => {
  expect((await cutOf(played([{ seconds: 20, loud: 0.2 }], root), song(0), 15, rest)).key).toBe(key)
})
