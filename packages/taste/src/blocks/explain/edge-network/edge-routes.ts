import { BlockPropertyError, counts, drawBlock, fixedFacts, keysOf, quote } from "../../../tree/index.js"
import type { Child, Place, TemplateProps } from "../../../tree/index.js"
import type { Geometry } from "@airdesign/doom"
import type { Kit } from "../../../parts/index.js"
import { linkKey } from "../../../families/labels/index.js"
import type { ZonePart, ZoneLink } from "../../../families/zones/index.js"
import { markOf, roleWords, serviceMark, type Role, type ServiceBadge } from "./edge-key.js"
import { flat } from "../../../families/maps/index.js"
import { arrangeLabels, crosses, overlaps, type Point, type Rect, type Size } from "./edge-labels.js"

export type Site = ZonePart & Point & { readonly type: Role; readonly key: string; readonly badge?: ServiceBadge }
export type Leg = ZoneLink & { readonly start: Site; readonly end: Site }

const limits = counts({ labelAttempts: 256 })
const box = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
const fixed = { w: "fixed", h: "fixed" } as const

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `edge-network: ${note}`)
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

export function markedSites(
  sites: readonly Site[],
  legs: readonly Leg[],
  centres: ReadonlyMap<string, Point>,
  room: Size,
  lit: ReadonlySet<Leg>,
  stated: string,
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
  const plain =
    overs.size === 1 &&
    stated.toLowerCase().includes([...overs][0]!.toLowerCase()) &&
    legs.every(({ says = "" }) => says.trim() === "")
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
  const clearOf = (candidates: readonly Point[], { w, h }: Size) =>
    candidates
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
  const labelAt = (
    candidates: readonly Point[],
    size: Size,
    field: string,
    name: string,
    draw: (place: Place) => Child,
  ) => {
    const choices = clearOf(candidates, size)
    if (choices.length === 0)
      refuse(field, `no clear space for ${name}. Shorten the label or split the map into regional routes`)
    labels.push({ choices, draw })
  }

  const plainLabels: (typeof labels)[number][] = []
  const evidence = new Set([...lit].flatMap(({ from, to }) => [from, to]))
  const keptLabels: (typeof labels)[number][] = []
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
    const { x, y } = at(site.name)
    const linesOf = (role: string) => [
      evidence.has(site.name)
        ? { words: name, size: "subheading" as const, style: "body2" as const, bold: true }
        : { words: name, size: "small" as const, style: "label" as const, bold: false },
      ...(role === "" ? [] : [{ words: role, size: "caption" as const, style: "caption" as const, bold: false }]),
    ]
    const sized = (role: string) => {
      const lines = linesOf(role)
      const widest = Math.max(
        ...lines.map(({ words, style, bold }) => kit.labelSize(bold ? `**${words}**` : words, style).w),
      )
      const width = Math.min(nameWidth, widest + iconWidth + textRoom)
      const height = Math.max(
        lines.reduce(
          (sum, { words, style, bold }) =>
            sum + kit.labelSize(bold ? `**${words}**` : words, style, width - iconWidth).h,
          0,
        ),
        iconSide,
      )
      const vertical = radiusOf(site) + gap + height / 2
      const horizontal = radiusOf(site) + gap + width / 2
      const candidates = [0, textRoom].flatMap((extra) => [
        { x, y: y - vertical - extra },
        { x, y: y + vertical + extra },
        { x: x + horizontal + extra, y },
        { x: x - horizontal - extra, y },
        { x: x + horizontal + extra, y: y - vertical - extra },
        { x: x - horizontal - extra, y: y - vertical - extra },
        { x: x + horizontal + extra, y: y + vertical + extra },
        { x: x - horizontal - extra, y: y + vertical + extra },
      ])
      return { role, candidates, size: { w: width, h: height } }
    }
    const drawOf = (role: string) => {
      const words = linesOf(role).map(({ words: said, size }, index) =>
        kit.part(
          "label",
          {
            name: index === 0 ? `Place: ${site.key}` : `Place role: ${site.key}`,
            text: said,
            size,
            align: "center",
            backdrop: "page",
            ...(index === 0 ? {} : { emphasis: "muted" }),
          },
          { sizing: { w: "fill", h: "hug" } },
        ),
      )
      const column = (place: Place): Child => ({
        type: "frame",
        name: `Place words: ${site.key}`,
        props: { ...place, layout: { mode: "column", align: "top-center", gap: 0, padding: flat } },
        children: words,
      })
      return (place: Place): Child =>
        badge === undefined
          ? column(place)
          : {
              type: "frame",
              name: `Place label: ${site.key}`,
              props: { ...place, layout: { mode: "row", align: "center-center", gap, padding: flat } },
              children: [
                serviceMark(`Service: ${site.key}`, badge.glyph, "{sizing.edgeNetwork.mark}"),
                column({ sizing: { w: "fill", h: "hug" } }),
              ],
            }
    }
    const roled = sized(roleWords[site.type])
    const plain = sized("")
    const { role, candidates, size } = clearOf(roled.candidates, roled.size).length > 0 ? roled : plain
    plainLabels.push({ choices: clearOf(plain.candidates, plain.size), draw: drawOf("") })
    keptLabels.push(
      evidence.has(site.name) ? { choices: clearOf(candidates, size), draw: drawOf(role) } : plainLabels.at(-1)!,
    )
    labelAt(candidates, size, "coordinates", name, drawOf(role))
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

  const arrangedWith = (stage: readonly (typeof labels)[number][]) => {
    labels.splice(0, stage.length, ...stage)
    return arrangeLabels(
      labels.map(({ choices }) => choices),
      limits.labelAttempts,
    )
  }
  const locations =
    arrangeLabels(
      labels.map(({ choices }) => choices),
      limits.labelAttempts,
    ) ??
    arrangedWith(keptLabels) ??
    arrangedWith(plainLabels)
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
