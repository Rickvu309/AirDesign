import art from "./face.json" with { type: "json" }
import { mangaFacts as facts } from "./facts.js"
import type { Flat, View } from "./view.js"

export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

export const landmarkAt =
  (turn: number) =>
  ([a, b, c, d]: readonly number[]) =>
    turn < art.quarter
      ? mix(a!, b!, turn / art.quarter)
      : turn < art.edge
        ? mix(b!, c!, (turn - art.quarter) / (art.edge - art.quarter))
        : mix(c!, d!, clamp((turn - art.edge) / (facts.rightAngle - art.edge)))

export function headFrame(view: View) {
  const cycle = facts.turn
  const yaw = (((view.turn % cycle) + cycle + facts.halfTurn) % cycle) - facts.halfTurn
  const { jaw: bone, ear: ears, landmarks } = art
  const side = yaw < 0 ? -1 : 1
  const turn = Math.abs(yaw)
  const tilt = Math.max(-bone.limit, Math.min(bone.limit, view.tilt))
  const across = Math.sin((turn * Math.PI) / facts.halfTurn)
  const nod = tilt * bone.nod * across ** facts.third
  const sine = Math.sin((tilt * Math.PI) / facts.halfTurn)
  const pitch = bone.swing * sine * Math.cos((Math.min(facts.rightAngle, turn) * Math.PI) / facts.halfTurn)
  const landmark = landmarkAt(turn)
  const near =
    turn <= facts.rightAngle
      ? landmark(landmarks.ear)
      : mix(landmarks.ear.at(-1)!, ears.temple, (turn - facts.rightAngle) / facts.rightAngle)
  const far = turn > facts.halfTurn - art.turn.farEar ? -ears.temple : ears.temple - turn * ears.recede
  const rise = ears.rise - pitch * ears.travel
  const drop = across * sine * ears.depth
  const ear: Flat = [near, rise + drop]
  const farEar: Flat = [far, rise - drop]
  return { turn, side, tilt, across, nod, pitch, landmark, ear, farEar }
}
