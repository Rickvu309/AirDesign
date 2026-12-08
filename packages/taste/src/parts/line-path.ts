import type { Point } from "../tree/index.js"

export const linePath = (track: readonly (Point | null)[]) =>
  track
    .map((point, at) =>
      point === null ? "" : `${at === 0 || track[at - 1] === null ? "M" : "L"}${point[0]} ${point[1]}`,
    )
    .filter((step) => step !== "")
    .join(" ")
