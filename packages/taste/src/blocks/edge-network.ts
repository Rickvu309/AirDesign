import { BlockPropertyError, counts, items, keysOf, text, type Property } from "../block-props.js"
import { drawBlock, type Child, type LayoutFrame, type Place } from "../block-tree.js"
import { fixedFacts } from "../fixed-facts.js"
import type { MapBounds, MapRegion } from "../map-geography.js"
import { clipMapRegions, worldCountriesFor } from "../map-outlines.js"
import type { Kit } from "../parts/define-part.js"
import { subtitleMeaning, titleMeaning } from "./chart.js"
import { linkKey } from "./card-labels.js"
import { defineBlock } from "./define-block.js"
import { keyOf, nextRoles, roles, roleMarks, serviceMark, type Role, type ServiceBadge } from "./edge-key.js"
import { arrangeLabels, crosses, overlaps, type Point, type Rect, type Size } from "./edge-labels.js"
import { flat, mapExtent, mapFrame, mapPlot, regionMark } from "./map.js"
import type { ZonePart } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"

const limits = counts({ parts: 8, links: 6, labelAttempts: 256 })
type Coordinates = readonly [longitude: number, latitude: number]
type Positions = Readonly<Record<string, Coordinates>>
type Site = ZonePart & Point & { readonly type: Role; readonly key: string; readonly badge?: ServiceBadge }
type Leg = ZoneLink & { readonly start: Site; readonly end: Site }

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
  accepts: (value): value is Positions =>
    isRecord(value) && Object.keys(value).length <= limits.parts && Object.values(value).every(isCoordinates),
}

const sampleParts: readonly ZonePart[] = [
  { name: "Lisbon", layer: "", type: "viewer", technology: "Browser", does: "Requests an object" },
  {
    name: "Madrid",
    layer: "",
    type: "pop",
    technology: "Amazon CloudFront",
    does: "Serves viewers",
    icon: "aws/cloudfront",
  },
  { name: "Warsaw", layer: "", type: "viewer", technology: "Browser", does: "Requests an object" },
  {
    name: "Berlin",
    layer: "",
    type: "pop",
    technology: "Amazon CloudFront",
    does: "Serves viewers",
    icon: "aws/cloudfront",
  },
  { name: "Frankfurt", layer: "", type: "regional-cache", technology: "CloudFront", does: "Caches objects" },
  { name: "Dublin", layer: "", type: "origin", technology: "Amazon S3", does: "Stores objects", icon: "aws/s3" },
]
const sampleLinks: readonly ZoneLink[] = [
  { from: "Lisbon", to: "Madrid", over: "HTTPS" },
  { from: "Warsaw", to: "Berlin", over: "HTTPS" },
  { from: "Madrid", to: "Frankfurt", over: "HTTPS" },
  { from: "Berlin", to: "Frankfurt", over: "HTTPS" },
  { from: "Frankfurt", to: "Dublin", over: "HTTPS" },
]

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
  const acrossSpare = room.w - w * scale - 2 * padding
  const x = (west + east) / 2 + acrossSpare / (scale * fixedFacts.thirdsInWhole)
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
    if (!isRole(part.type)) refuse("parts", `give ${part.name} type viewer, pop, regional-cache or origin`)
    const point = Object.hasOwn(positions, part.name) ? positions[part.name] : undefined
    if (point === undefined) refuse("coordinates", `give WGS84 coordinates for ${part.name}`)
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
    if (link.over.trim() === "") refuse("links", `name the protocol from ${link.from} to ${link.to} in over`)
    return { ...link, start, end }
  })
  if (!legs.some(({ start }) => start.type === "viewer")) refuse("links", "show a viewer reaching a point of presence")
  for (const site of sites.filter(({ type }) => type === "regional-cache")) {
    if (!legs.some(({ end }) => end === site) || !seen.has(site.name))
      refuse("links", `route through ${site.name} from a point of presence to an origin`)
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

function markedSites(
  sites: readonly Site[],
  legs: readonly Leg[],
  centres: ReadonlyMap<string, Point>,
  room: Size,
  kit: Kit,
) {
  const markSize = kit.number("{sizing.edgeNetwork.mark}")
  const gap = kit.number("{space.100}")
  const textRoom = kit.number("{space.300}")
  const nameWidth = kit.number("{sizing.edgeNetwork.name}")
  const radius = markSize / 2
  const at = (name: string) => centres.get(name)!
  const markers = sites.map((site) => {
    const { x, y } = at(site.name)
    return { site, rect: { x: x - radius, y: y - radius, w: markSize, h: markSize } }
  })
  const routes = legs.map((leg) => {
    const start = at(leg.from)
    const end = at(leg.to)
    const dx = end.x - start.x
    const dy = end.y - start.y
    const across = Math.abs(dx) >= Math.abs(dy)
    const x = across ? Math.sign(dx) * radius : 0
    const y = across ? 0 : Math.sign(dy) * radius
    return {
      leg,
      start: { x: start.x + x, y: start.y + y },
      end: { x: end.x - x, y: end.y - y },
      direction: across ? (dx >= 0 ? "right" : "left") : dy >= 0 ? "down" : "up",
      fetch: leg.start.type !== "viewer",
    }
  })
  for (const [index, { site, rect }] of markers.entries()) {
    if (markers.slice(index + 1).some(({ rect: other }) => overlaps(rect, other)))
      refuse("coordinates", `separate the markers near ${site.name} or split the map into regional routes`)
    if (
      routes.some(
        ({ leg: { from, to }, start, end }) => from !== site.name && to !== site.name && crosses(start, end, rect),
      )
    )
      refuse("links", `a leg passes behind ${site.name}. Split the map into regional routes`)
  }
  const occupied = markers.map(({ rect }) => rect)
  const labels: { readonly choices: readonly Rect[]; readonly draw: (place: Place) => Child }[] = []
  const labelAt = (
    candidates: readonly Point[],
    size: Size,
    field: string,
    name: string,
    draw: (place: Place) => Child,
  ) => {
    const { w, h } = size
    const choices = candidates
      .map(({ x, y }) => ({ x: x - w / 2, y: y - h / 2, w, h }))
      .filter(
        (rect) =>
          rect.x >= 0 &&
          rect.y >= 0 &&
          rect.x + rect.w <= room.w &&
          rect.y + rect.h <= room.h &&
          !occupied.some((prior) => overlaps(rect, prior)) &&
          !routes.some(({ start, end }) => crosses(start, end, rect)),
      )
    if (choices.length === 0)
      refuse(field, `no clear space for ${name}. Shorten the label or split the map into regional routes`)
    labels.push({ choices, draw })
  }

  const marks = markers.map(({ site, rect }) => {
    const { part, props } = roleMarks[site.type]
    const mark = kit.part(
      part,
      { name: `Mark: ${site.key}`, ...props },
      { absolute: true, box: { ...box, ...rect }, sizing: fixed },
    )
    const name = site.name.trim()
    const { badge } = site
    const iconSide = badge === undefined ? 0 : markSize
    const iconWidth = badge === undefined ? 0 : iconSide + gap
    const width = Math.min(nameWidth, kit.labelSize(name, "label").w + iconWidth + textRoom)
    const { h } = kit.labelSize(name, "label", width - iconWidth)
    const height = Math.max(h, iconSide)
    const { x, y } = at(site.name)
    const vertical = radius + gap + height / 2
    const horizontal = radius + gap + width / 2
    const words = { name: `Place: ${site.key}`, text: name, size: "small", align: "center", backdrop: "page" }
    labelAt(
      [0, textRoom].flatMap((extra) => [
        { x, y: y - vertical - extra },
        { x, y: y + vertical + extra },
        { x: x + horizontal + extra, y },
        { x: x - horizontal - extra, y },
        { x: x + horizontal + extra, y: y - vertical - extra },
        { x: x - horizontal - extra, y: y - vertical - extra },
        { x: x + horizontal + extra, y: y + vertical + extra },
        { x: x - horizontal - extra, y: y + vertical + extra },
      ]),
      { w: width, h: height },
      "coordinates",
      name,
      (place) =>
        badge === undefined
          ? kit.part("label", words, place)
          : {
              type: "frame",
              name: `Place label: ${site.key}`,
              props: { ...place, layout: { mode: "row", align: "center-center", gap, padding: flat } },
              children: [
                serviceMark(`Service: ${site.key}`, badge.glyph, "{sizing.edgeNetwork.mark}"),
                kit.part("label", words, { sizing: { w: "fill", h: "hug" } }),
              ],
            },
    )
    return mark
  })

  const names = keysOf(legs.map(({ from, to }) => `${from} to ${to}`))
  const arrows = routes.map((route, index) => {
    const { leg, start: a, end: b, direction, fetch } = route
    const x = b.x - a.x
    const y = b.y - a.y
    const text = linkKey(leg.says?.trim() ?? "", leg.over).trim()
    const w = Math.min(nameWidth, kit.labelSize(text, "caption").w + textRoom)
    const { h } = kit.labelSize(text, "caption", w)
    const name = names[index]!
    const length = Math.hypot(x, y)
    const normal = { x: -y / length, y: x / length }
    const clearance = (w * Math.abs(normal.x) + h * Math.abs(normal.y)) / 2 + gap
    const thirds = fixedFacts.thirdsInWhole
    const endShare = fixedFacts.half / thirds
    const candidates = [fixedFacts.half, 1 / thirds, 2 / thirds, endShare, 1 - endShare].flatMap((share) =>
      [1, -1].map((sign) => ({
        x: a.x + x * share + normal.x * clearance * sign,
        y: a.y + y * share + normal.y * clearance * sign,
      })),
    )
    labelAt(candidates, { w, h }, "links", name, (place) =>
      kit.part(
        "label",
        { name: `Protocol: ${name}`, text, size: "caption", align: "center", backdrop: "page", emphasis: "muted" },
        place,
      ),
    )
    return kit.part("arrow", {
      name: `Leg: ${name}`,
      from: `Mark: ${leg.start.key}`,
      to: `Mark: ${leg.end.key}`,
      route: "straight",
      direction,
      ...(fetch ? { message: "reply" } : { emphasis: "emphasised" }),
    })
  })

  const locations = arrangeLabels(
    labels.map(({ choices }) => choices),
    limits.labelAttempts,
  )
  if (locations === undefined)
    refuse("coordinates", "shorten the labels or split the map into regional routes to make space")
  return [
    ...marks,
    ...arrows,
    ...labels.map((label, index) =>
      label.draw({
        absolute: true,
        box: { ...box, ...locations[index]! },
        sizing: { w: "fixed", h: "hug" },
      }),
    ),
  ]
}

const guidance =
  "Give WGS84 coordinates by name and direct each request using from, to and over. Split crowded routes into regional maps."

export const edgeNetwork = defineBlock({
  name: "edge-network",
  need: "explain",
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
    parts: items(
      ["name", "layer", "type", "technology", "does"],
      sampleParts,
      { min: 0, max: limits.parts },
      ["icon"],
      "Use viewer, pop, regional-cache or origin for type. Leave layer empty.",
    ),
    zones: items(["name", "icon"], [], { min: 0, max: 0 }, ["within"], "Leave empty."),
    links: items(["from", "to", "over"], sampleLinks, { min: 0, max: limits.links }, ["says"]),
    coordinates,
  },
  variants: [],
  build: ({ title, subtitle, parts, links, coordinates }, kit, form): LayoutFrame => {
    const sites = sitesOf(parts, coordinates, kit.icons !== "none")
    const legs = legsOf(links, sites)
    const compact = form === "compact"
    const width = kit.number(compact ? "{sizing.edgeNetwork.minimum.w}" : "{sizing.edgeNetwork.default.w}")
    const room = {
      w: width - kit.number("{sizing.edgeNetwork.key}") - kit.number("{space.200}"),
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
            fills: [{ kind: "solid", color: "{part.region.land}", opacity: "{opacity.650}" }],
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
        fills: [{ kind: "solid", color: { var: "background2" } }],
      },
    })
    const routes: LayoutFrame = {
      type: "frame",
      name: "Geographic routes",
      props: { box: { ...box, ...room }, sizing: fixed },
      children: markedSites(sites, legs, centres, room, kit),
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
        new Set(sites.map(({ type }) => type)),
        legs.some(({ start }) => start.type !== "viewer"),
        new Map(sites.flatMap(({ badge }) => (badge === undefined ? [] : [[badge.glyph, badge.name]]))),
        { side: "{sizing.edgeNetwork.mark}", width: "{sizing.edgeNetwork.key}" },
        kit,
      ),
      "countries",
      "",
      kit,
    )
  },
  advice: guidance,
})
