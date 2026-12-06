import * as doom from "@airdesign/doom"
import { num } from "./content.js"

const spot = (point: doom.Point) => `${num(point.x)} ${num(point.y)}`

export function pathOps(d: string): string {
  return doom
    .pathSegments(d)
    .map((segment) =>
      segment.kind === "move"
        ? `${spot(segment.to)} m`
        : segment.kind === "line"
          ? `${spot(segment.to)} l`
          : segment.kind === "cubic"
            ? `${spot(segment.c1)} ${spot(segment.c2)} ${spot(segment.to)} c`
            : "h",
    )
    .join(" ")
}
