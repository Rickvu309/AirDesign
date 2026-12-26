import type { Box3, Matrix4, Object3D, Vector3 } from "three"
import type { Shot } from "../film.js"
import type { Rig } from "../light/rig.js"
import type { Moment, StageLight } from "../light/show.js"
import type { Window } from "../light/window.js"
import type { Eye } from "../pose/eye.js"

export type Acting = {
  readonly most: number
  readonly under: number | null
  readonly leaves: number
  readonly stops?: Pick<Shot, "freeze" | "thaw">
  readonly dress?: (beat: number) => void
  readonly window?: (beat: number) => Window
  readonly samples?: number
  readonly light?: StageLight
  readonly ground?: string
  readonly rig?: Rig
  readonly pose: (beat: number, moment: Moment, put: (place: Matrix4, index: number) => void) => void
  readonly plain?: (beat: number) => number
  readonly eye: (beat: number) => Eye
  readonly open?: (beat: number) => number
  readonly reach: (beat: number) => { readonly at: Vector3; readonly radius: number }
}
export type Lying = { readonly mesh: Object3D; readonly box: Box3 }
export type Act = {
  readonly thing: Object3D
  readonly lying: Lying | null
  readonly on: (shot: Shot, film: { readonly ratio: number; readonly bpm: number; readonly fps: number }) => Acting
}
