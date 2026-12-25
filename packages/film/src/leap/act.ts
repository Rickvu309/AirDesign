import type { Box3, Matrix4, Object3D, Vector3 } from "three"
import type { Shot } from "../film.js"
import type { Moment } from "../light/show.js"
import type { Eye } from "../pose/eye.js"

export type Acting = {
  readonly most: number
  readonly under: number
  readonly leaves: number
  readonly count: (beat: number) => number
  readonly pose: (beat: number, moment: Moment, put: (place: Matrix4) => void) => void
  readonly eye: (beat: number) => Eye
  readonly reach: (beat: number) => { readonly at: Vector3; readonly radius: number }
}
export type Lying = { readonly mesh: Object3D; readonly box: Box3 }
export type Act = {
  readonly thing: Object3D
  readonly lying: Lying
  readonly on: (shot: Shot, ratio: number) => Acting
}
