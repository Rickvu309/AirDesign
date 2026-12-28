import type { FilmShot } from "@airdesign/film"

export function groundOf(shot: FilmShot): string {
  if ("actors" in shot) return shot.ground
  return shot.ground?.kind === "solid" ? shot.ground.color : "transparent"
}
