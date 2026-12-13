import { counts } from "../../tree/index.js"
import { figureFacts } from "./facts.js"
import { number } from "./scene.js"
import { exact, fail, isRecord } from "./scene-read.js"

export type Shadows = { softness: number; occlusion: number; radius?: number }

export const shadowDefaults = counts({ softness: 0.4, occlusion: 1 })

const fields = ["softness", "occlusion", "radius"]
const unit = number(0, 1)
const reachOf = number(figureFacts.smallest, figureFacts.reach)

export function readShadows(raw: unknown): Shadows {
  if (raw === undefined) return { ...shadowDefaults }
  if (!isRecord(raw)) return fail("studio", "studio shadows is an object { softness, occlusion, radius }")
  exact(raw, "studio", fields, "studio shadows takes " + fields.join(", "))
  return {
    softness: raw.softness === undefined ? shadowDefaults.softness : unit(raw.softness, "studio shadows softness"),
    occlusion: raw.occlusion === undefined ? shadowDefaults.occlusion : unit(raw.occlusion, "studio shadows occlusion"),
    ...(raw.radius === undefined ? {} : { radius: reachOf(raw.radius, "studio shadows radius") }),
  }
}
