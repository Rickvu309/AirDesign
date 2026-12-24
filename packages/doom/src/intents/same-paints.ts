import { type Paint, embeddedPng, sameValue, sha256 } from "../model/index.js"

const storedName = /^[0-9a-f]{64}$/

export function samePaints(now: unknown, was: unknown): boolean {
  if (sameValue(now, was)) return true
  if (!Array.isArray(now) || !Array.isArray(was) || now.length !== was.length) return false
  return now.every((paint: Paint, at) => {
    const drawn = was[at] as Paint
    if (sameValue(paint, drawn)) return true
    if (paint.kind !== "image" || drawn.kind !== "image" || !storedName.test(paint.asset)) return false
    const bytes = embeddedPng(drawn.asset)
    return bytes !== null && sameValue(paint, { ...drawn, asset: sha256(bytes) })
  })
}
