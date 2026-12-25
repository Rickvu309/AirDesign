import type { Matrix4 } from "three"
import { Vector3 } from "three"
import { describe, expect, it } from "vitest"
import { copiesOf, jump, land, paperAt } from "./beats.js"
import { eyeAt } from "./camera.js"
import { crowdAt, under } from "./crowd.js"
import { planOf } from "./plan.js"
import type { Standing } from "./standing.js"

const standing: Standing = {
  box: { x: 0.5, y: 0.4, half: 0.25 },
  print: { x: 0.1, y: 0, width: 0.8, height: 0.7 },
  lean: 0,
  body: { left: -0.9, right: 0.9, low: -0.6, high: 0.6 },
  base: [0, 0],
  thick: 0.3,
  rolls: false,
  shine: 1,
  pale: false,
}
const sheet = { width: 2, height: 1.6, unit: 2 }

function played(many: number, beats: number, ratio = 16 / 9) {
  const copies = copiesOf(many, beats)
  const plan = planOf(standing, sheet, -0.15, copies, ratio)
  const crowd = crowdAt(plan, standing, -0.15, copies)
  return {
    copies,
    eye: (beat: number) => eyeAt(beat, beat / beats, plan, copies, ratio),
    at(beat: number) {
      const places: Matrix4[] = []
      crowd(beat, (place) => places.push(place.clone()))
      return places
    },
  }
}

const middle = (place: Matrix4) => new Vector3().setFromMatrixPosition(place)
const lowest = (place: Matrix4) =>
  Math.min(...[-0.9, 0.9].flatMap((x) => [-0.6, 0.6].map((y) => new Vector3(x, y, 0).applyMatrix4(place).y)))

describe("a thing that leaps out of its photo", () => {
  it("makes as many copies as its beats have time for", () => {
    expect(played(256, 12).at(11.9)).toHaveLength(256)
    expect(played(256, 8).at(7.9)).toHaveLength(2)
    expect(played(256, 5).at(4.9)).toHaveLength(1)
    expect(played(1, 12).at(11.9)).toHaveLength(1)
  })

  it("keeps every copy where it was when more step out of it", () => {
    const { at, copies } = played(256, 12)
    let before = at(5.99)
    for (let beat = 6; beat < 11; beat += 0.01) {
      const now = at(beat)
      expect(now.length).toBeGreaterThanOrEqual(before.length)
      const moved = before.map((place, index) => middle(place).distanceTo(middle(now[index]!)))
      expect(Math.max(...moved), `at ${beat.toFixed(2)}`).toBeLessThan(0.9)
      before = now
    }
    expect(copies.doublings).toBe(8)
  })

  it("lands on the ground, clear of its neighbours, and leaves the hole only once it has jumped", () => {
    const { at, copies } = played(256, 12)
    const landed = at(11.9)
    for (const place of landed) expect(lowest(place)).toBeCloseTo(under, 2)
    const spots = landed.map(middle)
    const near = spots.slice(1).map((spot) => spot.distanceTo(spots[0]!))
    expect(Math.min(...near)).toBeGreaterThan(0.5)
    expect(paperAt(jump - 0.01, copies).gone).toBe(false)
    expect(paperAt(land, copies).gone).toBe(true)
  })

  it("lands beside its print, clear of the corner of a turned one", () => {
    const narrow = { ...standing, body: { left: -0.1, right: 0.1, low: -0.9, high: 0.9 } }
    for (const turn of [-0.6, 0, 0.35]) {
      const { to, broad, reach } = planOf(narrow, sheet, turn, copiesOf(1, 12), 16 / 9)
      const corner = (sheet.width * Math.cos(turn) + sheet.height * Math.abs(Math.sin(turn))) / 2
      expect(to[0] - broad / 2).toBeGreaterThan(corner)
      expect(reach[0]).toBeCloseTo(corner)
    }
  })

  it.each([16 / 9, 1, 9 / 16])("is watched by a camera that never cuts, at %f", (ratio) => {
    const { eye } = played(256, 12, ratio)
    for (let beat = 0; beat < 12; beat += 0.02) {
      const [now, next] = [eye(beat), eye(beat + 0.02)]
      expect(next.at.distanceTo(now.at)).toBeLessThan(now.focus * 0.12)
      expect(now.at.y).toBeGreaterThan(0.5)
    }
  })
})
