import { counts } from "../../tree/index.js"
import type { Camera, Point } from "./camera.js"
import { figureFacts as f } from "./facts.js"
import { readCamera } from "./scene.js"
import { fail } from "./scene-read.js"
import { studioFrame } from "./studio-frame.js"
import type { Lens } from "./studio-lens.js"

export const eyeOptics = counts({ normal: 35, tilt: 30, aspect: 1.5 })

export type Standing = { readonly at: Point; readonly tilt: number }

const radians = Math.PI / f.halfTurn

const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= f.reach

export function readEye(raw: Readonly<Record<string, unknown>>): { camera: Camera; eye: Standing } {
  const { eye, azimuth, elevation, target, focus, aperture } = raw
  if (!Array.isArray(eye) || eye.length !== f.triple || !eye.every(finite))
    return fail(
      "camera",
      "camera eye is the point [x, y, z] the view stands at, such as [0, -150, 150] for an eye 150 cm above the floor",
    )
  if (azimuth === undefined)
    return fail(
      "camera",
      "an eye view needs azimuth, the way it looks: -90 looks toward +y, 90 toward -y, 0 toward -x and 180 toward +x",
    )
  if (target !== undefined)
    return fail("camera", "an eye view looks along its azimuth from the eye: leave target off and turn azimuth")
  if (focus !== undefined || aperture !== undefined)
    return fail("camera", "an eye view stays sharp: leave focus and aperture off")
  const tilt = elevation === undefined ? 0 : elevation
  if (typeof tilt !== "number" || !(Math.abs(tilt) <= eyeOptics.tilt))
    return fail(
      "camera",
      "an eye view's elevation is -30 to 30 degrees: it looks that far down, or up when negative, and keeps verticals vertical",
    )
  const camera = readCamera({ azimuth, elevation: 0 })
  const at = studioFrame(camera).screen(eye as unknown as Point)
  return { camera, eye: { at, tilt } }
}

export function eyeLens({ at: [x, y, depth], tilt }: Standing, tall: number, reach: number): Lens {
  return {
    distance: reach,
    center: [x, y, depth - reach],
    window: framed(x, y + reach * Math.tan(tilt * radians), tall * eyeOptics.aspect, tall),
    pupil: 0,
    standing: true,
  }
}

const framed = (x: number, y: number, wide: number, tall: number) => ({
  x0: x - wide,
  x1: x + wide,
  y0: y - tall,
  y1: y + tall,
})
