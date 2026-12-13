import { BlockPropertyError, counts, items, keysOf, text, type Property, quote } from "../../../tree/index.js"
import { drawBlock, type Child, type LayoutFrame, type Place, type TemplateProps } from "../../../tree/index.js"
import type { Geometry } from "@airdesign/doom"
import { fixedFacts } from "../../../tree/index.js"
import type { MapBounds, MapRegion } from "../../../tree/index.js"
import { clipMapRegions, worldCountriesFor } from "../../../map-outlines.js"
import type { Kit } from "../../../parts/index.js"
import { subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { linkKey } from "../../../families/labels/index.js"
import { grownKits } from "../standalone-fill.js"
import { defineBlock } from "../../../families/kit/index.js"
import { keyOf, markOf, nextRoles, roles, serviceMark, type Role, type ServiceBadge } from "./edge-key.js"
import { sampleLinks, sampleParts } from "./sample.js"
import { arrangeLabels, crosses, overlaps, type Point, type Rect, type Size } from "./edge-labels.js"
import { flat, mapExtent, mapFrame, mapPlot, regionMark } from "../../../families/maps/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const limits = counts({ parts: 8, links: 6, labelAttempts: 256 })
type Coordinates = readonly [longitude: number, latitude: number]
type Positions = Readonly<Record<string, Coordinates>>
type Site = ZonePart & Point & { readonly type: Role; readonly key: string; readonly badge?: ServiceBadge }
type Leg = ZoneLink & { readonly start: Site; readonly end: Site }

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
  accepts: (value): value is Positions =>
    isRecord(value) && Object.keys(value).length <= limits.parts && Object.values(value).every(isCoordinates),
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
    if (link.over.trim() === "") refuse("links", `name the protocol from ${link.from} to ${link.to} in over`)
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

export function litLegs(legs: readonly Leg[], focus: readonly string[] | null): ReadonlySet<Leg> {
  if (focus !== null) {
    const unknown = focus.find((name) => !legs.some(({ to }) => to === name))
    if (unknown !== undefined) refuse("focus", `${quote(unknown)} receives no leg: name a site in links`)
    return new Set(legs.filter(({ to }) => focus.includes(to)))
  }
  const into = (name: string) => legs.filter(({ to }) => to === name).length
  const shared = [...new Set(legs.map(({ to }) => to))].sort((a, b) => into(b) - into(a) || a.localeCompare(b))[0]
  const target = shared !== undefined && into(shared) > 1 ? shared : legs.find(({ end }) => end.type === "origin")?.to
  return new Set(legs.filter(({ to }) => to === target))
}

function markedSites(
  sites: readonly Site[],
  legs: readonly Leg[],
  centres: ReadonlyMap<string, Point>,
  room: Size,
  lit: ReadonlySet<Leg>,
  kit: Kit,
) {
  const markSize = kit.number("{sizing.edgeNetwork.mark}")
  const sideOf = (type: Role) =>
    type === "regional-cache"
      ? kit.number("{sizing.edgeNetwork.cache}")
      : type === "pop"
        ? kit.number("{sizing.edgeNetwork.pop}")
        : markSize
  const gap = kit.number("{space.100}")
  const textRoom = kit.number("{space.300}")
  const nameWidth = kit.number("{sizing.edgeNetwork.name}")
  const radiusOf = (site: Site) => sideOf(site.type) / 2
  const at = (name: string) => centres.get(name)!
  const markers = sites.map((site) => {
    const { x, y } = at(site.name)
    const side = sideOf(site.type)
    return { site, rect: { x: x - side / 2, y: y - side / 2, w: side, h: side } }
  })
  const routeOf = (leg: Leg, across: boolean) => {
    const start = at(leg.from)
    const end = at(leg.to)
    const dx = end.x - start.x
    const dy = end.y - start.y
    const out = radiusOf(leg.start)
    const into = radiusOf(leg.end)
    const sign = across ? Math.sign(dx) : Math.sign(dy)
    return {
      leg,
      across,
      start: across ? { x: start.x + sign * out, y: start.y } : { x: start.x, y: start.y + sign * out },
      end: across ? { x: end.x - sign * into, y: end.y } : { x: end.x, y: end.y - sign * into },
      direction: across ? (dx >= 0 ? "right" : "left") : dy >= 0 ? "down" : "up",
      outSide: (across ? (dx >= 0 ? "r" : "l") : dy >= 0 ? "b" : "t") as "t" | "r" | "b" | "l",
      inSide: (across ? (dx >= 0 ? "l" : "r") : dy >= 0 ? "t" : "b") as "t" | "r" | "b" | "l",
    }
  }
  const leaning = (leg: Leg) => {
    const { x: ax, y: ay } = at(leg.from)
    const { x: bx, y: by } = at(leg.to)
    return Math.abs(bx - ax) >= Math.abs(by - ay)
  }
  const ratio = (leg: Leg) => {
    const { x: ax, y: ay } = at(leg.from)
    const { x: bx, y: by } = at(leg.to)
    const [major, minor] = [Math.abs(bx - ax), Math.abs(by - ay)].sort((a, b) => b - a)
    return minor! / Math.max(major!, 1)
  }
  const routes = legs.map((leg) => routeOf(leg, leaning(leg)))
  for (const site of sites) {
    const ends = routes.flatMap((route, index) => [
      ...(route.leg.from === site.name ? [{ index, side: route.outSide }] : []),
      ...(route.leg.to === site.name ? [{ index, side: route.inSide }] : []),
    ])
    for (const side of new Set(ends.map(({ side }) => side))) {
      const sharing = ends.filter((end) => end.side === side)
      if (sharing.length < 2) continue
      const turned = sharing.reduce((best, end) =>
        ratio(routes[end.index]!.leg) > ratio(routes[best.index]!.leg) ? end : best,
      )
      const route = routes[turned.index]!
      routes[turned.index] = routeOf(route.leg, !route.across)
    }
  }
  const overs = new Set(legs.map(({ over }) => over.trim()))
  const plain = overs.size === 1 && legs.every(({ says = "" }) => says.trim() === "")
  const labelled = () => !plain
  for (const [index, { site, rect }] of markers.entries()) {
    if (markers.slice(index + 1).some(({ rect: other }) => overlaps(rect, other)))
      refuse("coordinates", `separate the markers near ${quote(site.name)} or split the map into regional routes`)
    if (
      routes.some(
        ({ leg: { from, to }, start, end }) => from !== site.name && to !== site.name && crosses(start, end, rect),
      )
    )
      refuse("links", `a leg passes behind ${quote(site.name)}. Split the map into regional routes`)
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
    const mark = markOf(kit, site.type, `Mark: ${site.key}`, {
      absolute: true,
      box: { ...box, ...rect },
      sizing: fixed,
    })
    const name = site.name.trim()
    const { badge } = site
    const iconSide = badge === undefined ? 0 : markSize
    const iconWidth = badge === undefined ? 0 : iconSide + gap
    const width = Math.min(nameWidth, kit.labelSize(name, "label").w + iconWidth + textRoom)
    const { h } = kit.labelSize(name, "label", width - iconWidth)
    const height = Math.max(h, iconSide)
    const { x, y } = at(site.name)
    const vertical = radiusOf(site) + gap + height / 2
    const horizontal = radiusOf(site) + gap + width / 2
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
    const { leg, start: a, end: b, direction, outSide, inSide } = route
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
    if (labelled())
      labelAt(candidates, { w, h }, "links", name, (place) =>
        kit.part(
          "label",
          { name: `Protocol: ${name}`, text, size: "caption", align: "center", backdrop: "page", emphasis: "muted" },
          place,
        ),
      )
    const arrow = kit.part("arrow", {
      name: `Leg: ${name}`,
      from: `Mark: ${leg.start.key}`,
      to: `Mark: ${leg.end.key}`,
      route: "straight",
      direction,
      emphasis: lit.has(leg) ? "emphasised" : "default",
    })
    const stroke = arrow.props?.stroke
    const geometry = arrow.props?.geometry
    if (typeof stroke !== "object" || typeof geometry !== "object" || geometry.kind !== "line") return arrow
    const line = geometry as Extract<Geometry, { kind: "line" }>
    const pinned = (point: Extract<Geometry, { kind: "line" }>["start"], site: "t" | "r" | "b" | "l") =>
      "node" in point ? { ...point, site } : point
    const props: TemplateProps = {
      ...arrow.props,
      geometry: { ...line, start: pinned(line.start, outSide), end: pinned(line.end, inSide) },
      stroke: lit.has(leg) ? { ...stroke, weight: kit.number("{sizing.edgeNetwork.lit}") } : stroke,
    }
    return drawBlock({ type: arrow.type, name: arrow.name, props })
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
  evidence: ["Components and the calls between them"],
  fill: (_props, kit) => grownKits(kit, ["{sizing.edgeNetwork.map.h}", "{sizing.edgeNetwork.compactMap.h}"]),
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
      { min: 0, max: limits.parts },
      ["icon"],
      "Use viewer, pop, regional-cache or origin for type. Leave layer empty.",
    ),
    zones: items(["name", "icon"], [], { min: 0, max: 0 }, ["within"], "Leave empty."),
    links: items(["from", "to", "over"], sampleLinks, { min: 0, max: limits.links }, ["says"]),
    coordinates,
  },
  variants: [],
  build: ({ title, subtitle, parts, links, coordinates, focus }, kit, form): LayoutFrame => {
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
      children: markedSites(sites, legs, centres, room, litLegs(legs, focus), kit),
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
        sites,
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
