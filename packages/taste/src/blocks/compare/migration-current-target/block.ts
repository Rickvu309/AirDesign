import {
  advise,
  BlockPropertyError,
  choice,
  counts,
  gridMost,
  type Item,
  items,
  names,
  text,
  quote,
} from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { migrationPoster, poster } from "./poster.js"
import { zoneLayout, type ZonePart, zoneFills } from "../../../families/zones/index.js"

const limits = counts({ zones: 4, standardZones: 3, id: 4 })
const flat = { t: 0, r: 0, b: 0, l: 0 }
const panels = ["Current", "Target"] as const
const sizes = ["auto", "slide", "poster"] as const
const statuses = ["Kept", "Moved", "Replaced", "Added", "Removed"] as const
const route = /\b(?:cutover|cut over|replicat\w*|migration tool|database migration service|azure migrate)\b/i

type Status = (typeof statuses)[number]
type Panel = (typeof panels)[number]
export type Appearance = Item<"id" | "zone" | "name" | "type" | "technology" | "status", "icon">

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `migration-current-target: ${note}`)
}

const appearance = (
  id: string,
  zone: string,
  name: string,
  type: string,
  technology: string,
  status: Status,
  icon: string,
): Appearance => ({ id, zone, name, type, technology, status, icon })

const current: readonly Appearance[] = [
  appearance("1", "Web", "Order website", "Web server", "Nginx", "Replaced", "tech/nginx"),
  appearance("2", "Services", "Nightly export", "Batch job", "Python", "Removed", "tech/python"),
  appearance("3", "Data", "Order database", "Database", "PostgreSQL", "Kept", "tech/postgresql"),
]

const target: readonly Appearance[] = [
  appearance("1", "Web", "Order website", "Web app", "App Service", "Replaced", "azure/app-service"),
  appearance("4", "Services", "Order events", "Queue", "Service Bus", "Added", "azure/service-bus"),
  appearance("3", "Data", "Order database", "Database", "PostgreSQL", "Kept", "tech/postgresql"),
]

const meaning: Readonly<Record<Status, string>> = {
  Kept: "unchanged",
  Moved: "new zone",
  Replaced: "new service",
  Added: "Target only",
  Removed: "Current only",
}

export function statusOf(raw: string, field: string): readonly Status[] {
  const words = raw
    .split(/,|\band\b|\u00b7|\+/i)
    .map((word) => word.trim().toLowerCase())
    .filter((word) => word !== "")
  const marks = words.map(
    (word) =>
      statuses.find((status) => status.toLowerCase() === word) ??
      refuse(field, `${quote(raw)} is no change mark: use Kept, Moved, Replaced, Added or Removed`),
  )
  const unique = statuses.filter((status) => marks.includes(status))
  const alone = unique.find((status) => status === "Kept" || status === "Added" || status === "Removed")
  if (unique.length === 0 || (alone !== undefined && unique.length > 1))
    refuse(field, `${quote(raw)} mixes marks: ${alone ?? "a part"} stands alone; only Moved and Replaced go together`)
  return unique
}

export const markText = (marks: readonly Status[]) =>
  marks.map((mark, at) => (at === 0 ? mark : mark.toLowerCase())).join(", ")

const same = (one: string, two: string) => one.trim().toLowerCase() === two.trim().toLowerCase()

const heldIn = (parts: readonly Appearance[], zone: string) =>
  parts.filter((part) => part.zone.trim() === zone.trim()).length

export type Pairing = {
  readonly parts: readonly ZonePart[]
  readonly used: readonly Status[]
  readonly shown: ReadonlyMap<string, { readonly status: string; readonly id: string }>
}

export function pairingOf(
  zones: readonly string[],
  byPanel: Readonly<Record<Panel, readonly Appearance[]>>,
  rows: "aligned" | "free" = "aligned",
): Pairing {
  const named = zones.map((zone) => zone.trim())
  const words = panels.flatMap((panel) =>
    byPanel[panel].flatMap(({ name, type, technology }) => [name, type, technology]),
  )
  const moving = words.find((word) => route.test(word))
  if (moving !== undefined)
    advise(
      "current",
      "block-form",
      `${moving} reads as part of the move itself, and this block compares before with after. For the route of the move and its cutover, use migration-flow.`,
    )
  const marked = new Map<string, { readonly part: Appearance; readonly marks: readonly Status[] }>()
  const parts: ZonePart[] = []
  for (const panel of panels) {
    const field = panel.toLowerCase()
    const list = byPanel[panel]
    const seen = new Set<string>()
    for (const part of list) {
      const id = part.id.trim()
      if (id === "" || id.length > limits.id)
        refuse(field, `give ${quote(part.name)} a short stable ID of up to ${String(limits.id)} characters, such as 1`)
      if (seen.has(id)) refuse(field, `${id} appears twice in ${panel}: give each part its own ID`)
      seen.add(id)
      if (!named.includes(part.zone.trim()))
        refuse(
          field,
          `${quote(part.name)} sits in ${quote(part.zone)}, which is no zone: add it to zones, or fix its spelling`,
        )
      const marks = statusOf(part.status, field)
      if (panel === "Current" && marks.includes("Added")) refuse(field, `${id} is Added, so it belongs only in target`)
      if (panel === "Target" && marks.includes("Removed"))
        refuse(field, `${id} is Removed, so it belongs only in current`)
      marked.set(`${panel} ${id}`, { part, marks })
      parts.push({
        name: `${panel} ${id}`,
        text: part.name,
        layer: part.zone.trim(),
        zone: panel,
        type: part.type,
        technology: part.technology,
        does: `ID ${id}: ${markText(marks)}`,
        ...(part.icon?.trim() ? { icon: part.icon } : {}),
      })
    }
  }
  const ids = new Set(panels.flatMap((panel) => byPanel[panel].map(({ id }) => id.trim())))
  let paired = 0
  for (const id of ids) {
    const before = marked.get(`Current ${id}`)
    const after = marked.get(`Target ${id}`)
    const one = before ?? after!
    const lone = one.marks.includes("Added") || one.marks.includes("Removed")
    if (before === undefined || after === undefined) {
      if (!lone)
        refuse(
          before === undefined ? "target" : "current",
          `${id} is ${markText(one.marks)} but appears in one panel only: add it to ${before === undefined ? "current" : "target"} with the same ID, or mark it ${before === undefined ? "Added" : "Removed"}`,
        )
      continue
    }
    if (lone)
      refuse("target", `${id} is ${markText(one.marks)} but appears in both panels: mark it Kept, Moved or Replaced`)
    paired += 1
    if (markText(before.marks) !== markText(after.marks))
      refuse(
        "target",
        `${id} is ${markText(before.marks)} in current but ${markText(after.marks)} in target: give it one mark`,
      )
    const moved = !same(before.part.zone, after.part.zone)
    const replaced =
      !same(before.part.name, after.part.name) ||
      !same(before.part.type, after.part.type) ||
      !same(before.part.technology, after.part.technology)
    if (moved !== before.marks.includes("Moved"))
      refuse(
        "target",
        moved
          ? `${id} changes zone from ${before.part.zone} to ${after.part.zone}: mark it Moved`
          : `${id} stays in ${before.part.zone}: drop Moved from its mark`,
      )
    if (replaced !== before.marks.includes("Replaced"))
      refuse(
        "target",
        replaced
          ? `${id} changes its name, type or technology: mark it Replaced`
          : `${id} keeps its name, type and technology: drop Replaced from its mark`,
      )
  }
  if (paired === 0)
    refuse(
      "target",
      "no part appears in both panels under one ID: give the parts that stay their stable IDs, or for two views without a part mapping use before-and-after",
    )
  if (rows === "aligned")
    for (const panel of panels)
      for (const zone of named) {
        const held = heldIn(byPanel[panel], zone)
        if (held !== 1)
          refuse(
            panel.toLowerCase(),
            `${panel} holds ${String(held)} parts in ${zone}: give each zone one part in each panel, or set size to poster, which gives every part its own row`,
          )
      }
  const empty = named.find((zone) => panels.every((panel) => heldIn(byPanel[panel], zone) === 0))
  if (empty !== undefined)
    refuse("zones", `${quote(empty)} holds no part in either panel: place a part in it, or drop the zone`)
  const used = statuses.filter((status) => [...marked.values()].some(({ marks }) => marks.includes(status)))
  const shown = new Map(
    [...marked].map(([name, { part, marks }]) => [name, { status: markText(marks), id: part.id.trim() }] as const),
  )
  return { parts, used, shown }
}

type Counts = {
  readonly size: (typeof sizes)[number]
  readonly zones: readonly string[]
  readonly current: readonly Appearance[]
  readonly target: readonly Appearance[]
}

const fitsSlide = ({ zones, current, target }: Counts) =>
  zones.length <= limits.zones &&
  current.length <= limits.zones &&
  target.length <= limits.zones &&
  zones.length >= Math.max(current.length, target.length)

function formOf(input: Counts) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fitsSlide(input) ? "poster" : undefined
}

export const migrationCurrentTarget = defineBlock({
  name: "migration-current-target",
  evidence: ["Current and target architecture with stable part IDs and change marks"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Compare current and target architecture by stable part IDs and change marks.",
  guidance: [
    "Use `before-and-after` for two views with no part mapping and `migration-flow` for the route of the move and its cutover.",
    `Name the functional zones in \`zones\`; they become columns shared by the Current and Target bands. Give each zone one part in \`current\` and one in \`target\`. Give every part a short stable \`id\`, such as 1, that stays the same across both panels even when its name changes, and a \`status\`: Kept, Moved, Replaced, Added or Removed, or "Moved, replaced" when it changes both zone and service. Added parts go only in target and Removed parts only in current. Up to ${String(limits.zones)} zones on a wide slide and ${String(limits.standardZones)} on a 4:3 slide. Size auto moves a larger comparison to a wide-slide poster of ${String(poster.zones)} zones. Set size to poster when a zone holds no part, or several, in one panel.`,
  ].join("\n\n"),
  layout: "graph",
  fill: (props, kit) => (formOf(props) === "poster" ? [] : zoneFills(kit, props)),
  formOf,
  minimum: (props) =>
    formOf(props) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : props.zones.length > limits.standardZones
        ? { w: "{sizing.migrationCurrentTarget.four.w}", h: "{sizing.migrationCurrentTarget.minimum.h}" }
        : { w: "{sizing.migrationCurrentTarget.minimum.w}", h: "{sizing.migrationCurrentTarget.minimum.h}" },
  props: {
    size: choice(sizes, "auto"),
    title: text("Azure keeps the order database and removes the nightly export", titleMeaning),
    zones: names(["Web", "Services", "Data"], { min: 1, max: gridMost.rows, best: `1 to ${String(poster.zones)}` }),
    current: items(
      ["id", "zone", "name", "type", "technology", "status"],
      current,
      { min: 1, max: gridMost.rows, best: `1 to ${String(poster.panel)}` },
      ["icon"],
      "Split it by zone if there are more parts.",
    ),
    target: items(
      ["id", "zone", "name", "type", "technology", "status"],
      target,
      { min: 1, max: gridMost.rows, best: `1 to ${String(poster.panel)}` },
      ["icon"],
      "Split it by zone if there are more parts.",
    ),
  },
  variants: [],
  advice: "Use shorter names, fewer zones, or split it by zone.",
  build: (input, kit) => {
    const { size, title, zones, current, target } = input
    const onPoster = formOf(input) === "poster"
    if (!onPoster && !fitsSlide(input))
      refuse(
        "size",
        `a slide holds up to ${String(limits.zones)} zones with one part in each zone of each panel: use auto or poster for a larger comparison`,
      )
    const { parts, used, shown } = pairingOf(
      zones,
      { Current: current, Target: target },
      size === "poster" ? "free" : "aligned",
    )
    if (onPoster) {
      const past = (field: string, given: number, most: number, kind: string) => {
        if (given > most)
          advise(
            field,
            "block-count",
            `${String(given)} ${kind} are more than the ${String(most)} a poster reads well with. Split it by functional zone, and repeat the aligned Current and Target layout.`,
          )
      }
      past("zones", zones.length, poster.zones, "zones")
      past("current", current.length, poster.panel, "current parts")
      past("target", target.length, poster.panel, "target parts")
      return migrationPoster(
        { title, zones, current, target, meanings: used.map((status) => `${status}: ${meaning[status]}`) },
        refuse,
        kit,
      )
    }
    const { child } = zoneLayout(
      {
        fields: true,
        marked: parts.flatMap(({ name }) => (shown.get(name)?.status === "Kept" ? [] : [name])),
        parts: parts.map((part) => ({
          ...part,
          does: `${shown.get(part.name)!.status}, ID ${shown.get(part.name)!.id}`,
          technology: [part.type.trim(), part.technology.trim()].filter(Boolean).join(", "),
        })),
        zones: panels.map((name) => ({ name, icon: "" })),
        links: [],
        limits: { most: limits.zones, across: panels.length },
        growth: kit.number("{sizing.migrationCurrentTarget.growth}"),
        routing: "lanes",
        plainLabels: true,
        refuse,
      },
      kit,
    )
    return {
      type: "frame",
      name: "Migration current and target",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: "{layout.region.body.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "center-center" },
      },
      children: [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        child,
      ],
    }
  },
})
