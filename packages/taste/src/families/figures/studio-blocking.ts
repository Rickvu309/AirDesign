import { counts, quote } from "../../tree/index.js"
import type { Studio } from "./studio-scene.js"

const limit = counts({ share: 0.12, percent: 100, listed: 2 })
const decor = new Set(["plant", "floorLamp"])

export function blockingProblems(scene: Studio, shares: ReadonlyMap<number, number>, kinds: readonly string[]) {
  return [...shares.entries()]
    .filter(([part, share]) => decor.has(kinds[part] ?? "") && share >= limit.share)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, limit.listed)
    .map(([part, share]) => {
      const name = quote(scene.names[part]!)
      return {
        code: "figure-view-blocked" as const,
        says: `${name} fills ${String(Math.round(share * limit.percent))}% of this view, standing in front of the room the reader came to see. Move ${name} to a corner or wall the camera does not face, or move the camera so ${name} stays at the edge of the view.`,
      }
    })
}
