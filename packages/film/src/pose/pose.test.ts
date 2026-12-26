import { describe, expect, it } from "vitest"
import type { Actor } from "../film.js"
import { sampleActor, sampleShot } from "../testing/sample-film.js"
import { coverOf, eyeOf } from "./eye.js"
import { spot } from "./patterns.js"
import { type Pose, poseOf } from "./pose.js"
import { eased } from "./timing.js"

const body = { ratio: 16 / 9, foot: -0.9, tall: 1, high: 1.8, fit: 0.7, sheet: false, letters: null }
const crowds = [
  "ring",
  "rows",
  "sun",
  "wall",
  "tunnel",
  "swarm",
  "rain",
  "spiral",
  "stack",
  "sphere",
  "line",
  "table",
  "avalanche",
] as const
const moves = [
  "still",
  "float",
  "spin",
  "flip",
  "wave",
  "double",
  "burst",
  "gather",
  "drop",
  "wake",
  "roll",
  "melt",
  "chase",
  "shake",
  "open",
  "assemble",
  "beat",
  "orbit",
  "hop",
  "turn",
] as const

const poseAt = (changes: Partial<Actor>, beat: number): Pose => {
  const actor = sampleActor(changes)
  return poseOf(sampleShot({ actors: [actor] }), actor, beat, body)
}
const crowd = (how: Actor["clone"]["how"], n: number) => ({ n, how, gap: 1, word: "", dress: 0 })
const placesOf = ({ count, place }: Pose) =>
  Array.from({ length: count }, (_, index) => {
    const into = spot()
    place(index, into)
    return [...into.at.toArray(), ...into.turn.toArray(), into.size, into.tall]
  })

describe("where the things in a shot stand", () => {
  it.each(crowds.flatMap((how) => moves.map((move) => ({ how, move }))))(
    "gives every copy a real place when a $how does $move",
    ({ how, move }) => {
      for (const beat of [0, 0.3, 1, 2.5, 4]) {
        const pose = poseAt({ clone: crowd(how, 40), move: { how: move, amount: 1, every: 1 } }, beat)
        for (const place of placesOf(pose)) expect(place.every(Number.isFinite)).toBe(true)
      }
    },
  )

  it.each(moves.filter((move) => move !== "still"))("moves something with %s", (move) => {
    const at = (how: (typeof moves)[number], beat: number) =>
      placesOf(poseAt({ clone: crowd("rows", 12), move: { how, amount: 1, every: 1 } }, beat))
    const beats = [0.2, 0.7, 1.3, 2.6]
    expect(beats.map((beat) => at(move, beat))).not.toEqual(beats.map((beat) => at("still", beat)))
  })

  it.each(["wave", "flip", "chase", "hop", "orbit", "turn"] as const)("never jumps with %s on fast beats", (how) => {
    for (const pattern of ["rows", "line", "wall"] as const)
      for (const every of [0.25, 0.5, 1]) {
        const at = (beat: number) =>
          placesOf(poseAt({ clone: crowd(pattern, 40), move: { how, amount: 1, every } }, beat))
        for (let next = every; next < 4; next += every) {
          const before = at(next - 1e-5)
          for (const [index, place] of at(next + 1e-5).entries())
            for (const axis of [0, 1, 2]) expect(Math.abs(place[axis]! - before[index]![axis]!)).toBeLessThan(0.02)
        }
      }
  })

  it("stands rows of a tall thing on the ground", () => {
    const actor = sampleActor({ clone: crowd("rows", 6) })
    for (const [, y] of placesOf(poseOf(sampleShot({ actors: [actor], floor: true }), actor, 1, body)))
      expect(y).toBeCloseTo(0.9 * 0.7 * 0.5)
  })

  it("stands a print on its edge, lays a tilted one on the floor, and piles prints up", () => {
    const sheet = { ...body, foot: -1, high: 2, fit: 0.625, sheet: true, letters: null }
    const placed = (changes: Partial<Actor>) => {
      const actor = sampleActor({ form: "print", ...changes })
      return placesOf(poseOf(sampleShot({ actors: [actor], floor: true }), actor, 1, sheet))
    }
    expect(placed({})[0]![1]).toBeCloseTo(0.625)
    expect(placed({ tilt: -90 })[0]![1]).toBeCloseTo(0)
    const heights = placed({ clone: crowd("stack", 30) }).map((place) => place[1]!)
    for (const how of ["melt", "hop"] as const) {
      const move = { how, amount: 1, every: 1 }
      for (const changes of [{ tilt: -90 }, { clone: crowd("stack", 20) }])
        expect(placed({ move, ...changes })[0]![1]).toBeGreaterThan(-0.01)
    }
    for (let level = 1; level < heights.length; level++) expect(heights[level]).toBeGreaterThan(heights[level - 1]!)
  })

  it.each([
    { thing: "a bottle", room: { foot: -1.6, tall: 3, high: 3.2, fit: 0.4 } },
    { thing: "a plate", room: { foot: -0.3, tall: 0.3, high: 0.6, fit: 0.9 } },
  ])("stacks $thing without gaps or overlap", ({ room }) => {
    const actor = sampleActor({ clone: crowd("stack", 9) })
    const levels = placesOf(poseOf(sampleShot({ actors: [actor] }), actor, 1, { ...body, ...room }))
    const high = levels[0]![7]! * room.high
    for (let level = 1; level < 9; level++) {
      const step = levels[level]![1]! - levels[level - 1]![1]!
      expect(step / high).toBeGreaterThan(0.95)
      expect(step / high).toBeLessThan(1.01)
    }
  })

  it("keeps an avalanche on the ground", () => {
    for (const beat of [0, 1.5, 3.7])
      for (const place of placesOf(poseAt({ clone: crowd("avalanche", 200) }, beat)))
        expect(place[1]! + body.foot * place[7]!).toBeGreaterThan(-0.02)
  })

  it("gives the same place each time it is asked, so a frame can be drawn alone", () => {
    const changes = { clone: crowd("swarm", 60), move: { how: "float" as const, amount: 1, every: 2 } }
    const later = placesOf(poseAt(changes, 2.25))
    placesOf(poseAt(changes, 0.5))
    expect(placesOf(poseAt(changes, 2.25))).toEqual(later)
  })

  it("doubles the copies on each beat until all are there", () => {
    const changes = { clone: crowd("wall", 6), move: { how: "double" as const, amount: 1, every: 1 } }
    expect([0.5, 1.5, 2.5, 3.5].map((beat) => poseAt(changes, beat).count)).toEqual([1, 2, 4, 6])
  })

  it("shows nothing before a thing comes in", () => {
    expect(poseAt({ at: 2 }, 1.9).count).toBe(0)
    expect(poseAt({ at: 2 }, 2).count).toBe(1)
  })

  it("empties the photo once its thing has left", () => {
    const leaving = { form: "photo" as const, move: { how: "out" as const, amount: 1, every: 9 } }
    expect(poseAt(leaving, 0)).toMatchObject({ print: true, empty: 0 })
    expect(poseAt(leaving, 3)).toMatchObject({ print: true, empty: 1 })
  })

  it.each(["roll", "assemble", "open", "wake"] as const)(
    "ends where it belongs after it has come in with %s",
    (how) => {
      const clone = crowd("rows", 24)
      const still = placesOf(poseAt({ clone, move: { how: "still", amount: 1, every: 1 } }, 4))
      const arrived = placesOf(poseAt({ clone, move: { how, amount: 1, every: 1 } }, 4))
      for (const [index, place] of arrived.entries())
        for (const at of [0, 1, 2]) expect(place[at]).toBeCloseTo(still[index]![at]!, 3)
    },
  )

  it("keeps a big ring close enough to see, in laps", () => {
    const far = (n: number) =>
      Math.max(...placesOf(poseAt({ clone: crowd("ring", n) }, 1)).map(([x, , z]) => Math.hypot(x!, z!)))
    expect(far(40)).toBeLessThan(8)
    expect(far(600)).toBeLessThan(20)
  })
})

describe("a photo world", () => {
  const waking = sampleActor({ form: "world", move: { how: "wake", amount: 1, every: 1 }, turn: 90, x: 0.4 })
  const woken = (beat: number) => poseOf(sampleShot({ beats: 8, actors: [waking], floor: true }), waking, beat, body)

  it("lies flat first, then stands up where its print lies", () => {
    expect([0, 0.5, 2, 3, 6].map((beat) => woken(beat).rise)).toEqual([0, 0, 0.3125, 0.5625, 1])
    expect([woken(0).empty, woken(6).empty]).toEqual([0, 1])
    const here = spot()
    woken(3).place(0, here)
    expect(here.at.toArray()).toEqual([0.4, 0, 0])
  })

  it("fills a film of any shape from the camera that took the photo", () => {
    const opened = sampleShot({ actors: [sampleActor({ form: "world" })] })
    for (const ratio of [16 / 9, 1, 9 / 16]) {
      const camera = { az: 0, el: 0, far: 2.78, mm: 50, x: 0, y: 0, roll: 0 }
      const { at, degrees, lens } = eyeOf(
        { ...opened, camera: { from: camera, to: camera, ease: "even" } },
        0,
        ratio,
        1,
      )
      const high = 2 * at.z * Math.tan((degrees * Math.PI) / 360)
      const cover = coverOf(opened, ratio, { x: 1, y: 0.75 })
      expect(high).toBeLessThanOrEqual(1.5 * cover + 1e-9)
      expect(high * ratio).toBeLessThanOrEqual(2 * cover + 1e-9)
      expect(lens).toBeLessThan(0.2)
    }
  })
})

describe("the camera's way", () => {
  it("does not swing over the top or into the thing with spring", () => {
    const from = { az: 0, el: 0, far: 12, mm: 120, x: 0, y: 0, roll: 0 }
    const shot = sampleShot({ camera: { from, to: { ...from, el: 86, far: 2, mm: 18 }, ease: "spring" } })
    for (let beat = 0; beat <= shot.beats; beat += 0.05) {
      const { at, look, up, degrees } = eyeOf(shot, beat, 16 / 9, 1)
      expect(at.distanceTo(look)).toBeGreaterThan(1.9)
      expect(up.y).toBeGreaterThanOrEqual(0)
      expect(degrees).toBeLessThan(70)
    }
  })

  it("is sharp on the front of a thing, not on its middle", () => {
    const shot = sampleShot({ actors: [sampleActor()] })
    expect(eyeOf(shot, 0, 16 / 9, 1).focus - eyeOf(shot, 0, 16 / 9, 1, () => 0.3).focus).toBeCloseTo(0.3, 6)
    const aside = { ...shot.camera.from, az: 60, el: 0, x: 0, y: 0 }
    const placed = (z: number) =>
      sampleShot({ actors: [sampleActor({ z })], camera: { from: aside, to: aside, ease: "even" } })
    expect(eyeOf(placed(0), 0, 16 / 9, 1).focus - eyeOf(placed(1), 0, 16 / 9, 1).focus).toBeCloseTo(0.5, 6)
  })

  it("does not shake for a landing the freeze has stopped", () => {
    const actor = sampleActor({ move: { how: "drop", amount: 1, every: 9 } })
    const shot = sampleShot({ actors: [actor] })
    const looks = (frozen: typeof shot) => eyeOf(frozen, 1.1, 16 / 9, 1).look.toArray()
    expect(looks({ ...shot, freeze: 0.5 })).toEqual(looks({ ...shot, actors: [sampleActor()] }))
    expect(looks(shot)).not.toEqual(looks({ ...shot, freeze: 0.5 }))
  })

  it.each(["glide", "push", "whip", "even", "snap", "spring"] as const)(
    "starts and ends on its marks with %s",
    (how) => {
      expect(eased(how, 0)).toBeCloseTo(0, 6)
      expect(eased(how, 1)).toBeCloseTo(1, 6)
    },
  )
})
