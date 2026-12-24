import { pathLimit } from "@airdesign/doom"

import { counts, type Point } from "../tree/index.js"

const { places } = counts({ places: 4 })

const rounded = (value: number) => Number(value.toFixed(places))

export function pathWithinLimit(written: (at: (value: number) => number) => string): string {
  const exact = written((value) => value)
  return exact.length <= pathLimit ? exact : written(rounded)
}

export const linePath = (track: readonly (Point | null)[]) =>
  pathWithinLimit((at) =>
    track
      .map((point, i) =>
        point === null ? "" : `${i === 0 || track[i - 1] === null ? "M" : "L"}${at(point[0])} ${at(point[1])}`,
      )
      .filter((step) => step !== "")
      .join(" "),
  )
