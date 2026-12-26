import type { Color, Texture, Vector3 } from "three"

export type Air = {
  readonly texture: Texture
  readonly sample: (u: number, v: number, direction: Vector3, colour: Color) => number
}
