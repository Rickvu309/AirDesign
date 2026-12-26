import {
  type Color,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
  SpotLight,
  Vector3,
  type WebGLRenderer,
} from "three"
import { fract, mix, radians } from "../pose/numbers.js"
import type { StudioPlan } from "./studio.js"

export type Lamp = {
  readonly at: Vector3
  readonly toward: Vector3
  readonly wide: number
  readonly power: number
  readonly color: Color
  readonly degrees: number
  readonly soft: number
  readonly near: number
  readonly far: number
  readonly bias: number
}

export type Before = {
  readonly renderer: WebGLRenderer
  readonly scene: Scene
  readonly camera: PerspectiveCamera
  readonly width: number
  readonly height: number
}

export type Rig = {
  readonly room: StudioPlan
  readonly strength: (at: number) => number
  readonly lamps: (at: number) => readonly Lamp[]
  readonly before?: (picture: Before) => boolean
  readonly softness: number
  readonly bias: number
  readonly film: { readonly contrast: number; readonly colour: number; readonly edges: number; readonly grain: number }
}

const golden = 0.6180339887
const blurs = { least: 0.3, most: 1.7 }
const lampBlur = 3

export const blurOn = (pass: number): number => mix(blurs.least, blurs.most, fract((pass + 0.5) * golden))

export function rigLamps() {
  const hung: SpotLight[] = []
  const upright = new Vector3(0, 1, 0)
  const sideways = new Vector3(1, 0, 0)
  const [along, side, top] = [new Vector3(), new Vector3(), new Vector3()]

  function lampFor(slot: number): SpotLight {
    const found = hung[slot]
    if (found !== undefined) return found
    const lamp = new SpotLight()
    lamp.castShadow = true
    lamp.decay = 2
    hung[slot] = lamp
    return lamp
  }

  return {
    hide() {
      for (const lamp of hung) lamp.visible = false
    },
    hang(
      scene: Object3D,
      lamps: readonly Lamp[],
      pass: number,
      [across, rise]: readonly [number, number],
      pixels: number,
    ) {
      for (const [slot, { at, toward, wide, power, color, degrees, soft, near, far, bias }] of lamps.entries()) {
        const lamp = lampFor(slot)
        if (lamp.parent !== scene) scene.add(lamp, lamp.target)
        lamp.visible = true
        along.subVectors(toward, at).normalize()
        side.crossVectors(along, Math.abs(along.y) > 0.95 ? sideways : upright).normalize()
        top.crossVectors(side, along)
        lamp.position
          .copy(at)
          .addScaledVector(side, across * wide)
          .addScaledVector(top, rise * wide)
        lamp.target.position.copy(toward)
        lamp.target.updateMatrixWorld()
        lamp.color.copy(color)
        lamp.intensity = power
        lamp.angle = degrees * radians
        lamp.penumbra = soft
        const { shadow } = lamp
        if (shadow.mapSize.x !== pixels) {
          shadow.mapSize.set(pixels, pixels)
          shadow.map?.dispose()
          shadow.map = null
        }
        shadow.camera.near = near
        shadow.camera.far = far
        shadow.camera.updateProjectionMatrix()
        shadow.radius = lampBlur * blurOn(pass)
        shadow.bias = -bias
        shadow.autoUpdate = power > 0 || shadow.map === null
      }
      for (const lamp of hung.slice(lamps.length)) lamp.visible = false
    },
  }
}
