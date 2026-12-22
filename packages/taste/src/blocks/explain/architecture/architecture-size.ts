import { pastMost, counts } from "../../../tree/index.js"
import type { Zone, ZonePart } from "../../../families/zones/index.js"

export const rules = counts({ layers: 3, zoned: 4, across: 3, elements: 9, links: 12, path: 6, zones: 6 })

export const poster = counts({ layers: 16, across: 8, elements: 20, links: 26, path: 20, zones: 14 })
export const sizes = ["auto", "slide", "poster"] as const
type Counts = {
  readonly size: (typeof sizes)[number]
  readonly elements: readonly ZonePart[]
  readonly links: readonly unknown[]
  readonly path: readonly string[]
  readonly zones: readonly Zone[]
}

function fitsCounts({ elements, links, path, zones }: Counts, limits: typeof rules | typeof poster) {
  return (
    elements.length <= limits.elements &&
    links.length <= limits.links &&
    path.length <= limits.path &&
    zones.length <= limits.zones
  )
}

function fits(input: Counts, limits: typeof rules | typeof poster, layers: number) {
  const rows = input.elements.map(({ layer }) => layer.trim())
  return (
    fitsCounts(input, limits) &&
    new Set(rows).size <= layers &&
    rows.every((layer) => rows.filter((name) => name === layer).length <= limits.across)
  )
}

export function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  const fitsSlide = fits(input, rules, input.zones.length === 0 ? rules.layers : rules.zoned)
  return input.size === "auto" && !fitsSlide ? "poster" : undefined
}

const things = { elements: "parts", links: "links", path: "parts on the path", zones: "zones" } as const

export function countsRead(input: Counts, limits: typeof rules | typeof poster, told: { reads: string; fix: string }) {
  for (const field of ["elements", "links", "path", "zones"] as const)
    pastMost(field, input[field].length, limits[field], { things: things[field], ...told })
}
