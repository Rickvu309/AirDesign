import { counts, quote } from "../../tree/index.js"
import type { Studio } from "./studio-scene.js"

const limit = counts({ share: 0.12, filled: 0.98, corner: 3, percent: 100, listed: 2 })
const enclosure = new Set(["box", "extrude", "rooms", "window"])
const decor = new Set(["plant", "floorLamp"])

export function blockingProblems(scene: Studio, shares: ReadonlyMap<number, number>, kinds: readonly string[]) {
  if (scene.room && scene.lens?.standing && shares.size <= limit.corner && shares.size < scene.names.length) {
    const walls = [...shares].filter(([part]) => enclosure.has(kinds[part] ?? ""))
    const filled = walls.reduce((sum, [, share]) => sum + share, 0)
    if (filled >= limit.filled) {
      const names = walls.map(([part]) => quote(scene.names[part]!)).join(" and ")
      return [
        {
          code: "figure-view-blocked" as const,
          says: `${names} ${walls.length === 1 ? "fills" : "fill"} ${String(Math.round(filled * limit.percent))}% of this view. Turn camera.azimuth toward the subject (-90 looks toward +y, 90 toward -y, 0 toward -x, 180 toward +x) or move camera.eye clear of it.`,
        },
      ]
    }
  }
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
