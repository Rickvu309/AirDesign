import type { Item } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import type { LegendEntry } from "../parts/legend.js"
import { linkKey } from "./card-labels.js"
import type { Refuse, Zone, ZonePart } from "./zone-layout.js"
import type { ZoneLink } from "./zone-links.js"

export type Router = Item<"name" | "type" | "technology" | "does", "icon" | "over">
export type Role = Item<"name" | "type" | "technology" | "does" | "over", "icon">
export type Cell = Item<"name" | "keys">

export const routingLayer = "Routing layer"

const mirrored = /\b(?:availability zones?|AZs?|regions?|mirrors?)\b/i
const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

export const cellHeading = (cell: string, failed: string, failure: string, keys = "") =>
  [
    [cell.trim(), keys.trim()].filter(Boolean).join(" · "),
    cell.trim() === failed.trim() ? `failed: ${failure.trim()}` : "",
  ]
    .filter(Boolean)
    .join(" ")

const roleIn = (role: string, cell: string) => `${role.trim()} in ${cell.trim()}`

export type Drawn = {
  readonly parts: readonly ZonePart[]
  readonly zones: readonly Zone[]
  readonly links: readonly ZoneLink[]
  readonly failed: readonly string[]
}

export function cellParts(
  {
    router,
    roles,
    cells,
    failed,
    failure,
  }: {
    readonly router: readonly Router[]
    readonly roles: readonly Role[]
    readonly cells: readonly Cell[]
    readonly failed: string
    readonly failure: string
  },
  refuse: Refuse,
  poster = false,
): Drawn {
  if (router.length === 0)
    refuse(
      "router",
      "give the cell router that assigns keys to cells; for mirrored zones with no router, use high-availability",
    )
  const zoned = cells.find(({ name }) => mirrored.test(name))
  if (zoned !== undefined)
    refuse(
      "cells",
      `${zoned.name} names a mirrored zone: for mirrored zones with no router or blast radius, use high-availability`,
    )
  if (cells.length < 2) refuse("cells", "give at least two cells, each a full copy of the stack")
  const unkeyed = cells.find(({ keys }) => keys.trim() === "")
  if (unkeyed !== undefined)
    refuse("cells", `give ${unkeyed.name} the keys the router sends to it in keys, such as Names A–M`)
  const names = cells.map(({ name }) => name.trim())
  const repeated = twice([...names, ...router.map(({ name }) => name.trim()), ...roles.map(({ name }) => name.trim())])
  if (repeated !== undefined) refuse("cells", `two parts or cells are named "${repeated}"; give each its own name`)
  if (!names.includes(failed.trim()))
    refuse(
      "failed",
      `name the failed cell, one of ${names.join(", ")}; for mirrored zones with no router or blast radius, use high-availability`,
    )
  if (failure.trim() === "")
    refuse("failure", "say what failed and who it reaches, such as database down, 50% of customers")
  if (roles.length === 0) refuse("roles", "give the roles every cell runs, such as API, workers and database")
  const unroute = roles.find(({ over }) => over.trim() === "")
  if (unroute !== undefined) refuse("roles", `say how traffic reaches ${unroute.name} in over, such as HTTPS`)
  const entry = router.at(-1)!
  const parts: ZonePart[] = [
    ...router.map(({ name, type, technology, does, icon = "" }) => ({
      name: name.trim(),
      layer: routingLayer,
      type,
      technology,
      does,
      icon,
    })),
    ...cells.flatMap((cell) =>
      roles.map(({ name, type, technology, does, icon = "" }) => ({
        name: roleIn(name, cell.name),
        text: name.trim(),
        layer: type.trim(),
        zone: cellHeading(cell.name, failed, failure, poster ? cell.keys : ""),
        type: "",
        technology,
        does,
        icon,
      })),
    ),
  ]
  const links: ZoneLink[] = [
    ...router.slice(1).map((each, at) => ({
      from: router[at]!.name.trim(),
      to: each.name.trim(),
      over: each.over?.trim() || "HTTPS",
    })),
    ...cells.map(({ name, keys }) => ({
      from: entry.name.trim(),
      to: roleIn(roles[0]!.name, name),
      says: keys.trim(),
      over: roles[0]!.over.trim(),
    })),
    ...cells.flatMap((cell) =>
      roles.slice(1).map((role, at) => ({
        from: roleIn(roles[at]!.name, cell.name),
        to: roleIn(role.name, cell.name),
        over: role.over.trim(),
      })),
    ),
  ]
  return {
    parts,
    zones: cells.map(({ name, keys }) => ({ name: cellHeading(name, failed, failure, poster ? keys : ""), icon: "" })),
    links,
    failed: roles.map(({ name }) => roleIn(name, failed)),
  }
}

export function cellKey(kit: Kit, poster = false): Child {
  const entries: LegendEntry[] = [
    { part: "arrow", words: linkKey(poster ? "Link:" : "Link: keys", "protocol", "labelled") },
    { part: "swatch", props: { mark: "highlighted-node" }, words: "Shaded: part of the failed cell" },
    { part: "swatch", props: { mark: "group" }, words: "Cell" },
  ]
  return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "hug", h: "hug" } })
}
