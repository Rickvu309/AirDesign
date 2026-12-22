import {
  pastMost,
  BlockPropertyError,
  counts,
  items,
  keysOf,
  text,
  type Property,
  quote,
  advise,
} from "../../../tree/index.js"
import { drawBlock, type LayoutFrame } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import type { MapBounds, MapRegion } from "../../../tree/index.js"
import { clipMapRegions, worldCountriesFor } from "../../../map-outlines.js"
import { subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { keyOf, nextRoles, roles, type Role } from "./edge-key.js"
import { sampleLinks, sampleParts } from "./sample.js"
import { type Leg, litLegs, markedSites, type Site } from "./edge-routes.js"
import { type Point, type Size } from "./edge-labels.js"
import { mapExtent, mapFrame, mapPlot, regionMark } from "../../../families/maps/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const limits = counts({ parts: 8, links: 6, labelAttempts: 256 })
type Coordinates = readonly [longitude: number, latitude: number]
type Positions = Readonly<Record<string, Coordinates>>

const focusProp: Property<readonly string[] | null> = {
  type: "null to light the legs into the site most legs share, [] for none, or the names of the sites whose incoming legs to light",
  default: null,
  accepts: (value): value is readonly string[] | null =>
    value === null || (Array.isArray(value) && value.every((name) => typeof name === "string" && name.trim() !== "")),
}

const box = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
const fixed = { w: "fixed", h: "fixed" } as const

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `edge-network: ${note}`)
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isCoordinates(value: unknown): value is Coordinates {
  if (!Array.isArray(value) || value.length !== 2) return false
  const [longitude, latitude]: readonly unknown[] = value
  return (
    typeof longitude === "number" &&
    typeof latitude === "number" &&
    Math.abs(longitude) <= fixedFacts.longitudeLimitDegrees &&
    Math.abs(latitude) <= fixedFacts.latitudeLimitDegrees
  )
}

const coordinates: Property<Positions> = {
  type: "WGS84 [longitude, latitude] pairs keyed by endpoint name",
  default: {
    Lisbon: [-9.14, 38.72],
    Madrid: [-3.7, 40.42],
    Warsaw: [21.01, 52.23],
    Berlin: [13.41, 52.52],
    Frankfurt: [8.68, 50.11],
    Dublin: [-6.26, 53.35],
  },
  accepts: (value): value is Positions => isRecord(value) && Object.values(value).every(isCoordinates),
}

const isRole = (value: string): value is Role => roles.some((role) => role === value)
const noLegs = "pins with no legs: use location-map"

function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (Array.isArray(raw.zones) && raw.zones.length > 0)
    refuse("zones", "leave zones empty. Positions come from coordinates")
  if (Array.isArray(raw.links) && raw.links.length === 0) refuse("links", noLegs)
  if (!Object.hasOwn(raw, "coordinates")) {
    if (
      Object.hasOwn(raw, "hops") ||
      Object.keys(raw).some((key) => /budget|latency|duration|time/i.test(key)) ||
      (Array.isArray(raw.links) && raw.links.some((link: unknown) => isRecord(link) && "ms" in link))
    )
      refuse("coordinates", "a hop list with a time budget and no map: use request-path")
    if ("parts" in raw && !("links" in raw)) refuse("links", noLegs)
    if ("parts" in raw || "links" in raw) refuse("coordinates", "give WGS84 coordinates for each endpoint")
  }
  if ("coordinates" in raw) {
    if (!("links" in raw)) refuse("links", noLegs)
    if (!("parts" in raw)) refuse("parts", "give typed viewers, points of presence and origins")
  }
}

function mapBounds(points: readonly Point[], room: Size, minSpan: number, padding: number): MapBounds {
  const west = Math.min(...points.map(({ x }) => x))
  const east = Math.max(...points.map(({ x }) => x))
  const south = Math.min(...points.map(({ y }) => y))
  const north = Math.max(...points.map(({ y }) => y))
  const w = Math.max(east - west, minSpan)
  const h = Math.max(north - south, minSpan)
  const scale = Math.min((room.w - 2 * padding) / w, (room.h - 2 * padding) / h)
  const across = room.w / scale / 2
  const up = room.h / scale / 2
  const x = (west + east) / 2
  const y = (south + north) / 2
  return { west: x - across, east: x + across, south: y - up, north: y + up }
}

function sitesOf(parts: readonly ZonePart[], positions: Positions, showBadges: boolean): readonly Site[] {
  const names = parts.map(({ name }) => name)
  if (names.some((name) => name.trim() === "") || new Set(names).size !== names.length)
    refuse("parts", "give every endpoint a unique name")
  for (const role of ["viewer", "pop", "origin"]) {
    if (!parts.some(({ type }) => type === role))
      refuse("parts", "require a viewer, a point of presence and an origin for a geographic request")
  }
  const keys = keysOf(names)
  return parts.map((part, index) => {
    if (!isRole(part.type)) refuse("parts", `give ${quote(part.name)} type viewer, pop, regional-cache or origin`)
    const point = Object.hasOwn(positions, part.name) ? positions[part.name] : undefined
    if (point === undefined) refuse("coordinates", `give WGS84 coordinates for ${quote(part.name)}`)
    const [x, y] = point
    const icon = showBadges ? (part.icon ?? "") : ""
    const badge =
      icon === ""
        ? undefined
        : {
            glyph: icon.includes("/") ? icon : `lucide/${icon}`,
            name: part.technology.trim() || part.name.trim(),
          }
    return { ...part, type: part.type, key: keys[index]!, x, y, ...(badge === undefined ? {} : { badge }) }
  })
}

function legsOf(links: readonly ZoneLink[], sites: readonly Site[]): readonly Leg[] {
  if (links.length === 0) refuse("links", noLegs)
  const byName = new Map(sites.map((site) => [site.name, site]))
  const seen = new Map<string, Set<string>>()
  const legs = links.map((link) => {
    const start = byName.get(link.from)
    const end = byName.get(link.to)
    if (start === undefined || end === undefined) refuse("links", `give both endpoints of ${link.from} to ${link.to}`)
    const next: readonly Role[] = nextRoles[start.type]
    if (!next.includes(end.type))
      refuse(
        "links",
        `${link.from} to ${link.to} must follow viewer → point of presence → optional regional edge cache → origin`,
      )
    const destinations = seen.get(link.from) ?? new Set()
    if (destinations.has(link.to)) refuse("links", `give ${link.from} to ${link.to} once`)
    destinations.add(link.to)
    seen.set(link.from, destinations)
    if (link.over.trim() === "")
      advise("links", "block-form", `${link.from} to ${link.to} names no protocol. Give it in over, such as HTTPS.`)
    return { ...link, start, end }
  })
  if (!legs.some(({ start }) => start.type === "viewer")) refuse("links", "show a viewer reaching a point of presence")
  for (const site of sites.filter(({ type }) => type === "regional-cache")) {
    if (!legs.some(({ end }) => end === site) || !seen.has(site.name))
      refuse("links", `route through ${quote(site.name)} from a point of presence to an origin`)
  }
  return legs
}

function centresOf(sites: readonly Site[], extent: ReturnType<typeof mapExtent>, spread: number, mark: number) {
  return new Map(
    sites.map((site) => {
      const together = sites.filter(({ x, y }) => x === site.x && y === site.y)
      const span = (together.length - 1) * spread
      const x = extent.acrossInset + (site.x - extent.west) * extent.scale
      const first = Math.max(mark, Math.min(extent.w + 2 * extent.acrossInset - mark - span, x - span / 2))
      return [
        site.name,
        {
          x: first + together.indexOf(site) * spread,
          y: extent.inset + (extent.north - site.y) * extent.scale,
        },
      ]
    }),
  )
}

const guidance =
  "Give WGS84 coordinates by name and direct each request using from, to and over. Split crowded routes into regional maps."

export const edgeNetwork = defineBlock({
  name: "edge-network",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  partBindings: { "part.map-pin.width": "sizing.edgeNetwork.pin.w", "part.map-pin.height": "sizing.edgeNetwork.pin.h" },
  layout: "graph",
  purpose: "Map a request from viewers through edge sites to its origin.",
  guidance,
  checkLines: true,
  checkInput,
  forms: ["default", "compact"],
  minimum: {
    default: { w: "{sizing.edgeNetwork.default.w}", h: "{sizing.edgeNetwork.default.h}" },
    compact: { w: "{sizing.edgeNetwork.minimum.w}", h: "{sizing.edgeNetwork.minimum.h}" },
  },
  props: {
    title: text("Madrid and Berlin share a Frankfurt cache", titleMeaning),
    subtitle: text("Illustrative CloudFront HTTPS routes to Amazon S3 in Dublin (eu-west-1)", subtitleMeaning),
    focus: focusProp,
    parts: items(
      ["name", "layer", "type", "technology", "does"],
      sampleParts,
      { min: 0, max: limits.parts, deferMax: true },
      ["icon"],
      "Use viewer, pop, regional-cache or origin for type. Leave layer empty.",
    ),
    zones: items(["name", "icon"], [], { min: 0, max: 0 }, ["within"], "Leave empty."),
    links: items(["from", "to", "over"], sampleLinks, { min: 0, max: limits.links, deferMax: true }, ["says"]),
    coordinates,
  },
  variants: [],
  build: ({ title, subtitle, parts, links, coordinates, focus }, kit, form): LayoutFrame => {
    const told = { reads: "a map", fix: "Split crowded routes into regional maps." }
    pastMost("parts", parts.length, limits.parts, { things: "endpoints", ...told })
    pastMost("links", links.length, limits.links, { things: "legs", ...told })
    const sites = sitesOf(parts, coordinates, kit.icons !== "none")
    const legs = legsOf(links, sites)
    const compact = form === "compact"
    const width = kit.number(compact ? "{sizing.edgeNetwork.minimum.w}" : "{sizing.edgeNetwork.default.w}")
    const keyed = kit.icons !== "none" && sites.some(({ badge }) => badge !== undefined)
    const room = {
      w: width - (keyed ? kit.number("{sizing.edgeNetwork.key}") : 0) - kit.number("{space.200}"),
      h: kit.number(compact ? "{sizing.edgeNetwork.compactMap.h}" : "{sizing.edgeNetwork.map.h}"),
    }
    const bounds = mapBounds(
      sites,
      room,
      kit.number("{sizing.edgeNetwork.minSpan}"),
      kit.number(compact ? "{sizing.edgeNetwork.compactMap.padding}" : "{sizing.edgeNetwork.map.padding}"),
    )
    const viewport: MapRegion = { bounds, code: "", name: "", outline: "" }
    const extent = mapExtent([viewport], room)
    const land = clipMapRegions(worldCountriesFor(bounds), bounds)
    if (land.length === 0) refuse("coordinates", "use a view with enough land to give the route a geographic reference")
    const centres = centresOf(
      sites,
      extent,
      kit.number("{sizing.edgeNetwork.colocated}"),
      kit.number("{sizing.edgeNetwork.mark}"),
    )
    const landMap = mapPlot(
      extent,
      land.map((region) => {
        const mark = regionMark(region, "land", kit)
        return drawBlock({
          type: mark.type,
          name: mark.name,
          props: {
            ...mark.props,
            fills: [{ kind: "solid", color: { var: "background2" } }],
            strokes: [{ kind: "solid", color: { var: "text2" }, opacity: kit.number("{sizing.edgeNetwork.border}") }],
            stroke: { weight: kit.number("{stroke.hairline}"), align: "center", dash: "solid" },
          },
        })
      }),
    )
    const clippedLand: LayoutFrame = { ...landMap, props: { ...landMap.props, clip: true } }
    const background = drawBlock({
      type: "shape",
      name: "Map background",
      props: {
        box: { ...box, ...room },
        sizing: fixed,
        geometry: { kind: "path", d: "M0 0L1 0 1 1 0 1Z" },
        fills: [{ kind: "solid", color: { var: "background" } }],
      },
    })
    const routes: LayoutFrame = {
      type: "frame",
      name: "Geographic routes",
      props: { box: { ...box, ...room }, sizing: fixed },
      children: markedSites(sites, legs, centres, room, litLegs(legs, focus), `${title} ${subtitle}`, kit),
    }
    const basemap: LayoutFrame = { type: "frame", name: "Basemap", children: [background, clippedLand] }
    return mapFrame(
      "Edge network",
      { title, subtitle },
      {
        type: "frame",
        name: "Map panel",
        props: { box: { ...box, ...room }, sizing: fixed },
        children: [basemap, routes],
      },
      keyOf(
        new Map(sites.flatMap(({ badge }) => (badge === undefined ? [] : [[badge.glyph, badge.name]]))),
        {
          side: "{sizing.edgeNetwork.mark}",
          width: "{sizing.edgeNetwork.key}",
        },
        kit,
      ),
      "countries",
      "",
      kit,
    )
  },
  advice: guidance,
})
