import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { clockOf } from "./clock.js"

let ready = () => {}
class SlowAudio {
  state = "suspended"
  currentTime = 0
  outputLatency = 0
  resume = () =>
    new Promise<void>((resolve) => {
      ready = () => {
        this.state = "running"
        resolve()
      }
    })
}

beforeEach(() => {
  vi.stubGlobal("AudioContext", SlowAudio)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

it("starts at the place and plays to the end that were set while the sound was still waking", async () => {
  const clock = clockOf()
  const started = clock.start(1, 4)
  clock.seek(2, 8)
  ready()
  expect(await started).toBe(true)
  expect(clock.at()).toBe(2)
  Object.assign(clock.context, { currentTime: 100 })
  expect(clock.at()).toBe(8)
})

it("does not start when it is stopped while the sound is still waking", async () => {
  const clock = clockOf()
  const started = clock.start(1, 4)
  clock.stop()
  ready()
  expect(await started).toBe(false)
  expect([clock.playing(), clock.at()]).toEqual([false, 1])
})

it("plays as loud as it was told before the sound was there, and changes while it plays", async () => {
  const joined: object[] = []
  const levels: number[] = []
  class Gain {
    gain
    constructor(_: unknown, { gain = 1 } = {}) {
      this.gain = { value: gain, setTargetAtTime: (level: number) => levels.push(level) }
    }
    connect(next: object) {
      joined.push(this)
      return next
    }
  }
  vi.stubGlobal("GainNode", Gain)
  vi.stubGlobal(
    "AudioBufferSourceNode",
    class {
      connect = (next: object) => next
      start = () => undefined
      stop = () => undefined
    },
  )
  const clock = clockOf()
  clock.loud(0.25)
  clock.use({ duration: 9 } as AudioBuffer)
  const started = clock.start(0, 4)
  ready()
  await started
  expect(joined).toContainEqual({ gain: expect.objectContaining({ value: 0.25 }) })
  clock.loud(0)
  expect(levels).toEqual([0])
})
