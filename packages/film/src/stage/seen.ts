import { type Box3, type Matrix4, type PerspectiveCamera, Vector3 } from "three"

export type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
export type Letter = Box & { readonly text: string }

const corner = new Vector3()

export function seenBy(camera: PerspectiveCamera) {
  const [low, top] = [
    { x: Infinity, y: Infinity },
    { x: -Infinity, y: -Infinity },
  ]
  return {
    hold({ min, max }: Pick<Box3, "min" | "max">, at: Matrix4) {
      for (let side = 0; side < 8; side++) {
        corner.set(side & 1 ? max.x : min.x, side & 2 ? max.y : min.y, side & 4 ? max.z : min.z)
        const { x, y, z } = corner.applyMatrix4(at).project(camera)
        if (Math.abs(z) > 1) continue
        low.x = Math.min(low.x, x)
        low.y = Math.min(low.y, y)
        top.x = Math.max(top.x, x)
        top.y = Math.max(top.y, y)
      }
    },
    box: (): Box | null =>
      top.x < low.x
        ? null
        : { x: (low.x + 1) / 2, y: (1 - top.y) / 2, width: (top.x - low.x) / 2, height: (top.y - low.y) / 2 },
  }
}

export function letterSeen(
  camera: PerspectiveCamera,
  text: string,
  box: Pick<Box3, "min" | "max">,
  at: Matrix4,
): Letter[] {
  const seen = seenBy(camera)
  seen.hold(box, at)
  const found = seen.box()
  return found === null ? [] : [{ ...found, text }]
}
