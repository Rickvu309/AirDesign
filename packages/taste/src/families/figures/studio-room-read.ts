import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { number, place } from "./scene.js"
import { exact, fail, isRecord } from "./scene-read.js"

export type Room = { readonly sun?: Point; readonly sky: number }

const most = counts({ sky: 4 })

export function readRoom(raw: unknown): Room | undefined {
  if (raw === undefined) return undefined
  if (!isRecord(raw)) return fail("studio", "studio room is an object { sun, sky }, such as { sun: [0.3, 0.8, 0.5] }")
  exact(raw, "studio", ["sun", "sky"], "studio room takes sun and sky")
  const sky =
    raw.sky === undefined
      ? 1
      : number(0, most.sky)(raw.sky, "studio room sky, the daylight from 0 for night to 4 for a bright overcast day,")
  if (raw.sun === undefined) return { sky }
  const sun = place(raw.sun, "studio room sun")
  const length = Math.hypot(...sun)
  if (!length || sun[2] <= 0)
    return fail(
      "studio",
      "studio room sun points from the room toward the sun in model axes with z up, so its z is above 0, such as [0.3, 0.8, 0.5]",
    )
  return { sky, sun: [sun[0] / length, sun[1] / length, sun[2] / length] }
}
