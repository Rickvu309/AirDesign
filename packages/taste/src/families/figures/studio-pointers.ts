import { figureCaps } from "./facts.js"
import { type Studio, stride } from "./studio-scene.js"

const span = figureCaps.parts + 1

export function withoutPointers(scene: Studio, kinds: readonly string[]): Studio {
  if (!kinds.includes("arrow")) return scene
  const kept = new Float64Array(scene.faces.length)
  let used = 0
  for (let at = 0; at < scene.faces.length; at += stride) {
    if (kinds[scene.faces[at + stride - 1]! % span] === "arrow") continue
    kept.set(scene.faces.subarray(at, at + stride), used)
    used += stride
  }
  return { ...scene, faces: kept.subarray(0, used) }
}
