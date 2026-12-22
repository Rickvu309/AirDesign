import { advise, BlockPropertyError, keysOf, names, text, counts, quote } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import {
  columnFrame,
  originBox,
  rowFrame,
  type Child,
  type LayoutFrame,
  type LayoutProps,
  type PartNode,
} from "../../../tree/index.js"
import {
  type MapBounds,
  type MapRegion,
  radiansOfDegrees,
  ukMapLicence,
  ukRegions,
  worldCountries,
} from "../../../tree/index.js"
import { sourceLine } from "../../../families/charts/index.js"
import { clipMapRegions, worldCountriesFor } from "../../../map-outlines.js"
import type { Kit } from "../../../parts/index.js"
import type { LegendAnchor } from "../../../parts/index.js"
import { type Plotted, plotted } from "../../../plotted-property.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ most: 12, listed: 20, keyColumn: 6 })
const pinWidth = "layout.region.locationMap.pin.w"
const pinHeight = "layout.region.locationMap.pin.h"
const flat = { t: 0, r: 0, b: 0, l: 0 }
const guidance =
  "Use separate location maps for the regional overview and detail, or the comparison block for a site list."
const box = { x: 0, y: 0, rotation: 0, flipH: false, flipV: false }
const fixed = { w: "fixed", h: "fixed" } as const

type Coordinates = readonly [name: string, longitude: number, latitude: number]
type Site = { readonly name: string; readonly key: string; readonly point: Coordinates; readonly number: number }
type MapPadding = { readonly sides: number; readonly above: number; readonly below: number }

const regions = new Map([...ukRegions, ...worldCountries].map((region) => [region.code, region]))
const ukCodes = new Set(ukRegions.map(({ code }) => code))

function regionsOf(field: string, codes: readonly string[]): MapRegion[] {
  return codes.map((code) => {
    const region = regions.get(code)
    if (region === undefined)
      throw new BlockPropertyError(
        field,
        `location-map: no outline for ${code}; use a Natural Earth ADM0_A3 or ONS ITL1 code.`,
      )
    return region
  })
}

function viewport(regions: readonly MapRegion[]): MapBounds {
  return {
    west: Math.min(...regions.map(({ bounds }) => bounds.west)),
    east: Math.max(...regions.map(({ bounds }) => bounds.east)),
    south: Math.min(...regions.map(({ bounds }) => bounds.south)),
    north: Math.max(...regions.map(({ bounds }) => bounds.north)),
  }
}

function dimensions(bounds: MapBounds, width: number, height: number) {
  const { west, east, south, north } = bounds
  const standardParallel = radiansOfDegrees((south + north) / 2)
  const aspect = ((east - west) * Math.cos(standardParallel)) / (north - south)
  const h = Math.min(height, width / aspect)
  return { w: h * aspect, h }
}

function contains({ west, east, south, north }: MapBounds, [, x, y]: Coordinates) {
  return x >= west && x <= east && y >= south && y <= north
}

function located(item: Plotted): item is Coordinates {
  return item[1] !== null && item[2] !== null
}

function mapPlot(
  name: string,
  regions: readonly MapRegion[],
  bounds: MapBounds,
  { size, padding }: { readonly size: ReturnType<typeof dimensions>; readonly padding: MapPadding },
  pins: readonly PartNode[],
  kit: Kit,
): LayoutFrame {
  const { west, east, south, north } = bounds
  const degreesAcross = (east - west) / size.w
  const degreesUp = (north - south) / size.h
  const northWithHeadroom = north + padding.above * degreesUp
  const plot = {
    box: { ...box, w: size.w + padding.sides * 2, h: size.h + padding.above + padding.below },
    sizing: fixed,
    layout: {
      mode: "plot",
      x: { kind: "linear", min: west - padding.sides * degreesAcross, max: east + padding.sides * degreesAcross },
      y: { kind: "linear", min: south - padding.below * degreesUp, max: northWithHeadroom },
      padding: flat,
    },
  } satisfies LayoutProps
  const worldCodes = new Set(regions.filter(({ code }) => !ukCodes.has(code)).map(({ code }) => code))
  const ukViewport = worldCodes.size === 0
  const landBounds = { ...bounds, north: ukViewport ? northWithHeadroom : north }
  const sourceRegions = ukViewport
    ? ukRegions
    : [
        ...regions.filter(({ code }) => ukCodes.has(code)),
        ...worldCountriesFor(bounds).filter(({ code }) => worldCodes.has(code)),
      ]
  const outlines = clipMapRegions(sourceRegions, landBounds)
  return {
    type: "frame",
    name,
    props: { box: plot.box, sizing: fixed },
    children: [
      kit.part(
        "card",
        { name: "Map background" },
        {
          box: plot.box,
          sizing: fixed,
          children: [
            {
              type: "frame",
              name: "Land",
              props: {
                box: {
                  ...box,
                  x: padding.sides,
                  y: ukViewport ? 0 : padding.above,
                  w: size.w,
                  h: ukViewport ? size.h + padding.above : size.h,
                },
                sizing: fixed,
                clip: true,
                layout: {
                  mode: "plot",
                  x: { kind: "linear", min: west, max: east },
                  y: { kind: "linear", min: south, max: landBounds.north },
                  padding: flat,
                },
              },
              children: outlines.map(({ code, outline, bounds: { west, east, south, north } }) =>
                kit.part(
                  "region",
                  { name: `Region: ${code}`, outline },
                  { plot: { x: [west, east], y: [south, north] } },
                ),
              ),
            },
          ],
        },
      ),
      {
        type: "frame",
        name: "Pins",
        props: plot,
        children: pins,
      },
    ],
  }
}

function keyOf(sites: readonly Site[], compact: boolean, kit: Kit): LayoutFrame {
  const entries = sites.map(({ key, name, number }) => ({ part: "text", key, words: `${String(number)}  ${name}` }))
  const long = entries.length > rules.most
  const split = long ? Math.ceil(entries.length / 2) : rules.keyColumn
  const columns =
    long || (compact && entries.length > split) ? [entries.slice(0, split), entries.slice(split)] : [entries]
  return {
    type: "frame",
    name: "Key columns",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", align: "top-left", gap: "{gap.related}", padding: flat },
    },
    children: columns.map((entries, index) =>
      kit.part(
        "legend",
        { name: index === 0 ? "Site key" : "Site key continued", entries, flow: "column" },
        { sizing: { w: "fill", h: "hug" } },
      ),
    ),
  }
}

type PinRoom = Readonly<{ sides: number; band: number; pinWidth: number; pinHeight: number }>

function namesBeside(
  sites: readonly Site[],
  bounds: MapBounds,
  size: ReturnType<typeof dimensions>,
  { sides, band, pinWidth, pinHeight }: PinRoom,
): readonly LegendAnchor[] {
  const across = ([, x]: Coordinates) => ((x - bounds.west) * size.w) / (bounds.east - bounds.west)
  const up = ([, , y]: Coordinates) => ((y - bounds.south) * size.h) / (bounds.north - bounds.south)
  const near = (site: Site) =>
    sites.filter((other) => other !== site && Math.abs(up(other.point) - up(site.point)) < band)
  const ahead = (site: Site, side: "left" | "right", other: Site) =>
    side === "right" ? across(other.point) - across(site.point) : across(site.point) - across(other.point)
  const open = (site: Site, side: "left" | "right") =>
    Math.min(
      (side === "right" ? size.w - across(site.point) : across(site.point)) + sides,
      ...near(site)
        .map((other) => ahead(site, side, other))
        .filter((distance) => distance >= 0),
    )
  const sideOf = new Map(
    sites.map((site) => [site, open(site, "right") >= open(site, "left") ? "right" : "left"] as const),
  )
  return sites.map((site) => {
    const x = across(site.point)
    const side = sideOf.get(site)!
    const obstacles = near(site)
      .map((other) => [other, ahead(site, side, other)] as const)
      .filter(([, distance]) => distance >= 0)
      .map(([other, distance]) => (sideOf.get(other) === side ? distance - pinWidth / 2 : distance / 2))
    const edge = (side === "right" ? size.w - x : x) + sides
    const [, longitude, latitude] = site.point
    return {
      place: {
        plot: { x: longitude, y: latitude + ((pinHeight / 2) * (bounds.north - bounds.south)) / size.h },
      },
      w: Math.min(edge, ...obstacles) - pinWidth / 2,
      h: band,
      part: "value-label",
      side,
      from: "centre",
      emphasis: "emphasised",
      text: site.name,
    }
  })
}

export const locationMap = defineBlock({
  name: "location-map",
  evidence: ["Places on a map"],
  purpose: "Show where named offices, sites or customers are.",
  guidance: `Give [name, longitude, latitude] in WGS84, most important first. Frame the sites with Natural Earth \`ADM0_A3\` country codes such as \`GBR\` or ONS \`ITL125CD\` UK region codes such as \`TLI\`. Use null for an unknown coordinate. If a site falls outside the main view, include it in a view defined by \`insetRegions\` and give that view an \`insetTitle\`. List names in \`insetSites\` to move sites inside both views into the inset. ${guidance}`,
  layout: "plot",
  minimum: {
    default: { w: "{sizing.locationMap.minimum.w}", h: "{sizing.locationMap.minimum.h}" },
    compact: { w: "{sizing.locationMap.minimum.w}", h: "{sizing.locationMap.minimum.compact.h}" },
  },
  forms: ["default", "compact"],
  partBindings: { "part.map-pin.width": pinWidth, "part.map-pin.height": pinHeight },
  props: {
    title: text("Four depots span southern Britain", titleMeaning),
    subtitle: text("Southern Britain, November 2026, illustrative sites", subtitleMeaning),
    items: {
      ...plotted(
        [
          ["Birmingham depot", -1.89983, 52.48142],
          ["Norwich depot", 1.29834, 52.62783],
          ["Newport depot", -2.99835, 51.58774],
          ["Plymouth depot", -4.14305, 50.37153],
        ],
        { min: 1, max: rules.listed },
      ),
      type: `up to ${String(rules.listed)} [name, longitude, latitude] sites, ${String(rules.most)} or fewer reading best, in importance order, coordinates in WGS84 or null when unknown. ${guidance}`,
    },
    regions: names(["TLF", "TLG", "TLH", "TLI", "TLJ", "TLK", "TLL"], { min: 1, max: regions.size }, "outline codes"),
    insetRegions: names([], { min: 0, max: regions.size }, "outline codes for the inset"),
    insetTitle: text("", "the place shown in the inset"),
    insetSites: names(
      [],
      { min: 0, max: rules.listed },
      "site names to show in the inset even if they fall in the main view",
    ),
    source: text("", "site data attribution, with the map attribution supplied automatically"),
  },
  variants: [],
  build: ({ title, subtitle, items, regions, insetRegions, insetTitle, insetSites, source }, kit, form) => {
    if (items.length > rules.most)
      advise(
        "items",
        "block-count",
        `${String(items.length)} sites are more than the ${String(rules.most)} a map key reads well with. Keep the sites the point needs, or list them in the comparison block.`,
      )
    const land = regionsOf("regions", regions)
    const insetLand = regionsOf("insetRegions", insetRegions)
    const bounds = viewport(land)
    const insetBounds = insetLand.length === 0 ? undefined : viewport(insetLand)
    if (insetBounds !== undefined && insetTitle.trim() === "")
      throw new BlockPropertyError("insetTitle", "location-map: name the area shown in the inset.")
    const keys = keysOf(items.map(([name]) => name))
    const known: Site[] = items.flatMap((point, index) =>
      located(point) ? [{ name: point[0], point, key: keys[index]!, number: index + 1 }] : [],
    )
    if (insetSites.some((name) => !known.some((site) => site.name === name)))
      throw new BlockPropertyError("insetSites", "location-map: list only sites with verified coordinates.")
    const main: Site[] = []
    const inset: Site[] = []
    for (const site of known) {
      const [, x, y] = site.point
      if (Math.abs(x) > fixedFacts.longitudeLimitDegrees || Math.abs(y) > fixedFacts.latitudeLimitDegrees)
        throw new BlockPropertyError(
          "items",
          `location-map: give ${quote(site.name)} a valid WGS84 longitude and latitude.`,
        )
      if (!insetSites.includes(site.name) && contains(bounds, site.point)) main.push(site)
      else if (insetBounds !== undefined && contains(insetBounds, site.point)) inset.push(site)
      else
        throw new BlockPropertyError(
          "items",
          `location-map: ${quote(site.name)} is outside its view. Supply outline codes for an inset that contains it.`,
        )
    }

    const compact = form === "compact"
    const padding = {
      sides: kit.number("{layout.region.locationMap.plot.padding}"),
      above: kit.number("{layout.region.locationMap.plot.pinHeadroom}"),
      below: kit.number("{layout.region.locationMap.plot.landClearance}"),
    }
    const pinRoom = {
      sides: padding.sides,
      band: kit.number("{layout.region.locationMap.plot.pinClearance}"),
      pinWidth: kit.number(`{${pinWidth}}`),
      pinHeight: kit.number(`{${pinHeight}}`),
    }
    const plotHeight = kit.number(
      compact ? "{layout.region.locationMap.plot.compact.h}" : "{layout.region.locationMap.plot.h}",
    )
    const height = plotHeight - padding.above - padding.below
    const insetWidth = kit.number("{layout.region.locationMap.inset.w}")
    const reserved = insetBounds === undefined ? 0 : insetWidth + kit.number("{layout.region.locationMap.inset.gap}")
    const mainSize = dimensions(
      bounds,
      kit.number("{layout.region.locationMap.views.w}") - padding.sides * 2 - reserved,
      height,
    )
    const insetSize =
      insetBounds === undefined
        ? undefined
        : dimensions(
            insetBounds,
            insetWidth - padding.sides * 2,
            height * kit.number("{layout.region.locationMap.inset.heightShare}"),
          )
    const room = new Map([
      ...namesBeside(main, bounds, mainSize, pinRoom).map((anchor, at) => [main[at]!, anchor] as const),
      ...(insetBounds === undefined || insetSize === undefined
        ? []
        : namesBeside(inset, insetBounds, insetSize, pinRoom).map((anchor, at) => [inset[at]!, anchor] as const)),
    ])
    const { labels, key } = kit.legendNames(
      known.map(({ name, key }) => ({ part: "map-pin", words: name, key, label: `Name: ${key}` })),
      [known.map((site) => room.get(site)!)],
      "native",
      () => keyOf(known, compact, kit),
    )
    const pinsOf = (sites: readonly Site[]) =>
      sites.flatMap((site) => {
        const [, x, y] = site.point
        const label = key === undefined ? "" : String(site.number)
        return [
          kit.part("map-pin", { name: `Pin: ${site.key}`, label }, { plot: { x, y } }),
          ...(key === undefined ? [labels[known.indexOf(site)]!] : []),
        ]
      })
    const unmapped = items.filter((point) => !located(point)).map(([name]) => name)
    const mapSource = [
      ...([...regions, ...insetRegions].some((code) => ukCodes.has(code))
        ? [`Office for National Statistics (UK ITL1 boundaries, Jan 2025), ${ukMapLicence}`]
        : []),
      ...([...regions, ...insetRegions].some((code) => !ukCodes.has(code))
        ? ["Natural Earth, 1:50m Admin 0 Countries (v5.1.2)."]
        : []),
    ].join(" ")
    const siteSource = source.trim()
    const attribution = [siteSource, siteSource === "" ? mapSource : `Boundaries: ${mapSource}`]
      .filter(Boolean)
      .join("\n")
    const solo = !compact && insetBounds === undefined && key === undefined && unmapped.length === 0
    const viewsWidth = solo
      ? kit.number("{layout.region.locationMap.views.solo.w}")
      : kit.number("{layout.region.locationMap.views.w}")
    const mapPadding = solo ? { ...padding, sides: (viewsWidth - mainSize.w) / 2 } : padding
    const map = mapPlot("Main map", land, bounds, { size: mainSize, padding: mapPadding }, pinsOf(main), kit)
    const insetFrame: Child[] =
      insetBounds === undefined || insetSize === undefined
        ? []
        : [
            {
              type: "frame",
              name: "Inset",
              props: {
                box: { ...box, w: "{layout.region.locationMap.inset.w}", h: 0 },
                sizing: { w: "fixed", h: "hug" },
                layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-center" },
              },
              children: [
                kit.part("label", {
                  name: "Inset title",
                  text: insetTitle,
                  size: "caption",
                  emphasis: "emphasised",
                  align: "center",
                }),
                mapPlot(
                  `Inset: ${insetTitle}`,
                  insetLand,
                  insetBounds,
                  { size: insetSize, padding },
                  pinsOf(inset),
                  kit,
                ),
              ],
            },
          ]
    const exhibit = rowFrame("Map exhibit", { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" }, [
      rowFrame(
        "Map views",
        {
          box: originBox(viewsWidth, 0),
          sizing: { w: "fixed", h: "hug" },
          gap: "{space.300}",
        },
        [map, ...insetFrame],
      ),
      columnFrame("Site list", { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" }, [
        ...(key === undefined ? [] : [key]),
        ...(unmapped.length === 0
          ? []
          : [kit.part("label", { name: "Unmapped", text: `Unmapped: ${unmapped.join(", ")}`, size: "caption" })]),
      ]),
    ])
    return {
      type: "frame",
      name: "Location map",
      props: {
        box: {
          ...box,
          x: "{layout.margin.side}",
          y: "{layout.region.body.y}",
          w: "{layout.region.locationMap.w}",
          h: compact ? "{layout.region.locationMap.compact.h}" : "{layout.region.locationMap.h}",
        },
        sizing: fixed,
        layout: { mode: "column", gap: compact ? 0 : "{space.100}", align: "top-left", padding: flat },
      },
      children: [
        ...(compact
          ? [
              ...(title === "" ? [] : [kit.part("label", { name: "Title", text: `**${title}**` })]),
              ...(subtitle === "" ? [] : [kit.part("label", { name: "Subtitle", text: subtitle, size: "caption" })]),
            ]
          : [chartHeader({ title, subtitle }, kit)]),
        exhibit,
        ...sourceLine(kit, attribution, solo ? { sizing: { w: "fill", h: "hug", maxW: viewsWidth } } : undefined, {
          name: "Attribution",
          breaks: "preserve",
          textSize: "caption",
        }),
      ],
    }
  },
  advice: guidance,
})
