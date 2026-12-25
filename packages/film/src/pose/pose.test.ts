import { describe, expect, it } from "vitest"
import type { Actor } from "../film.js"
import { sampleActor, sampleShot } from "../testing/sample-film.js"
import { spot } from "./patterns.js"
import { type Pose, poseOf } from "./pose.js"
import { eased } from "./timing.js"

const body = { ratio: 16 / 9, foot: -0.9, tall: 1, fit: 0.7 }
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

describe("the camera's way", () => {
  it.each(["glide", "push", "whip", "even", "snap", "spring"] as const)(
    "starts and ends on its marks with %s",
    (how) => {
      expect(eased(how, 0)).toBeCloseTo(0, 6)
      expect(eased(how, 1)).toBeCloseTo(1, 6)
    },
  )
})
