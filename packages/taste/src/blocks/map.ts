import { BlockPropertyError, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { type MapRegion, ukMapAttribution, ukRegions, worldCountries } from "../map-geography.js"
import type { Kit } from "../parts/define-part.js"
import type { RampFill } from "../ramps.js"
import { chartHeader } from "./chart.js"

export const geography = ["uk", "countries"] as const
export type Geography = (typeof geography)[number]

const outlines = {
  uk: new Map(ukRegions.map((region) => [region.code, region])),
  countries: new Map(worldCountries.map((region) => [region.code, region])),
}

export const mapRules = counts({ countries: 60 })
export const flat = { t: 0, r: 0, b: 0, l: 0 } as const
export const hug = { w: "hug", h: "hug" } as const
const fixed = { w: "fixed", h: "fixed" } as const
const atOrigin = { x: 0, y: 0, rotation: 0, flipH: false, flipV: false } as const

export function regionsOf(geography: Geography, codes: readonly string[], field: string): readonly MapRegion[] {
  if (codes.length > mapRules.countries)
    throw new BlockPropertyError(field, "Map at most 60 areas. Split the map into smaller geographies.")
  const known = outlines[geography]
  const selected = codes.map((code) => {
    const region = known.get(code)
    if (region === undefined)
      throw new BlockPropertyError(
        field,
        `No outline for ${JSON.stringify(code)}. Use an ${geography === "uk" ? "ITL125CD UK region" : "ADM0_A3 Natural Earth country"} code.`,
      )
    return region
  })
  return geography === "uk" ? ukRegions : selected
}

export function mapExtent(
  regions: readonly MapRegion[],
  room: { readonly w: number; readonly h: number },
  inset = 0,
  acrossInset = inset,
) {
  const west = Math.min(...regions.map(({ bounds }) => bounds.west))
  const east = Math.max(...regions.map(({ bounds }) => bounds.east))
  const south = Math.min(...regions.map(({ bounds }) => bounds.south))
  const north = Math.max(...regions.map(({ bounds }) => bounds.north))
  const scale = Math.min((room.w - 2 * acrossInset) / (east - west), (room.h - 2 * inset) / (north - south))
  return { west, east, south, north, scale, inset, acrossInset, w: (east - west) * scale, h: (north - south) * scale }
}

type Extent = ReturnType<typeof mapExtent>

export function mapPlot(extent: Extent, children: readonly Child[]): LayoutFrame {
  const { west, south, east, north, w, h, inset, acrossInset, scale } = extent
  const margin = inset / scale
  const acrossMargin = acrossInset / scale
  return {
    type: "frame",
    name: "Map",
    props: {
      box: { ...atOrigin, w: w + 2 * acrossInset, h: h + 2 * inset },
      sizing: fixed,
      layout: {
        mode: "plot",
        x: { kind: "linear", min: west - acrossMargin, max: east + acrossMargin },
        y: { kind: "linear", min: south - margin, max: north + margin },
        padding: flat,
      },
    },
    children,
  }
}

export function regionMark(region: MapRegion, fill: "land" | "missing" | RampFill | "diverging lower", kit: Kit) {
  const { code, name, outline, bounds } = region
  return kit.part(
    "region",
    { name: `Region: ${name} (${code})`, outline, fill, edge: "map" },
    { plot: { x: [bounds.west, bounds.east], y: [bounds.south, bounds.north] }, sizing: { w: "fill", h: "fill" } },
  )
}

export function mapFrame(
  name: string,
  header: { readonly title: string; readonly subtitle: string },
  map: LayoutFrame,
  key: Child,
  geography: Geography,
  source: string,
  kit: Kit,
  {
    keySide = "right",
    sourcePart = false,
  }: { readonly keySide?: "left" | "right"; readonly sourcePart?: boolean } = {},
): LayoutFrame {
  const keyFirst = keySide === "left"
  const cited = source
    .trim()
    .replace(/^source:\s*/iu, "")
    .replace(/\.$/u, "")
  const attribution =
    geography === "uk"
      ? ukMapAttribution.replace(/^Source: /u, "Boundaries: ").replace(". Contains", ".\nContains")
      : "Boundaries: Natural Earth."
  return {
    type: "frame",
    name,
    props: {
      box: {
        ...atOrigin,
        x: "{layout.margin.side}",
        y: "{layout.region.body.y}",
        w: "{layout.region.body.w}",
        h: "{layout.region.body.h}",
      },
      sizing: fixed,
      layout: { mode: "column", gap: "{space.150}", padding: flat, align: "top-left" },
    },
    children: [
      chartHeader(header, kit),
      {
        type: "frame",
        name: "Map and key",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: {
            mode: "row",
            gap: keyFirst ? "{space.350}" : "{space.200}",
            padding: flat,
            align: keyFirst ? "center-left" : "center-center",
          },
        },
        children: keyFirst
          ? [
              key,
              {
                type: "frame",
                name: "Map column",
                props: {
                  sizing: { w: "fill", h: "fill" },
                  layout: { mode: "row", gap: 0, padding: flat, align: "center-center" },
                },
                children: [map],
              },
            ]
          : [map, key],
      },
      !keyFirst && cited !== ""
        ? kit.part("source-line", { text: cited, boundaryCredit: attribution })
        : sourcePart && cited !== ""
          ? kit.part("source-line", { text: cited, attribution })
          : kit.part("label", {
              name: sourcePart || !keyFirst ? "Boundaries" : "Source",
              text: cited === "" ? attribution : `Source: ${cited}.\n${attribution}`,
              size: "caption",
              emphasis: "muted",
            }),
    ],
  }
}
