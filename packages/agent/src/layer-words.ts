import * as doom from "@airdesign/doom"
import { quote, type Said, say } from "@airdesign/taste"

export function named(fold: doom.Doom, id: doom.NodeId): Said {
  const label = doom.propOf(fold.nodes.get(id), "name")
  return label ? say`${quote(label)} (${id})` : say`${id}`
}

export const moved = (by: number) => say`${by > 0 ? "down" : "up"} ${Math.abs(by)} px`

export const holder = (fold: doom.Doom, id: doom.NodeId) => doom.parentOf(fold.nodes.get(id))?.id
