import { drawBlock, type Child, type LayoutFrame, type Place } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import type { LegendEntry } from "../../../parts/index.js"
import { flat, hug } from "../../../families/maps/index.js"

export const roles = ["viewer", "pop", "regional-cache", "origin"] as const
export type Role = (typeof roles)[number]

const box = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const

export const nextRoles = {
  viewer: ["pop"],
  pop: ["regional-cache", "origin"],
  "regional-cache": ["origin"],
  origin: [],
} satisfies Record<Role, readonly Role[]>

export const roleMarks = {
  viewer: { part: "map-pin", props: { label: "", emphasis: "muted" } },
  pop: { part: "point", props: { shape: "circle", fill: "ring", tone: "ink" } },
  "regional-cache": { part: "point", props: { shape: "square", tone: "ink" } },
  origin: { part: "point", props: { shape: "diamond", tone: "ink" } },
} satisfies Record<Role, Pick<Exclude<LegendEntry, { part: "text" }>, "part" | "props">>

type SizeName = `{${string}}`
export type ServiceBadge = { readonly glyph: string; readonly name: string }

export function serviceMark(name: string, glyph: string, side: SizeName): ReturnType<typeof drawBlock> {
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "icon", name: glyph },
      box: { ...box, w: side, h: side },
      sizing: { w: "fixed", h: "fixed" },
      ...(glyph.startsWith("lucide/")
        ? {
            strokes: [{ kind: "solid", color: { var: "text2" } }],
            stroke: { weight: "{stroke.icon}", align: "center", dash: "solid" },
          }
        : {}),
    },
  })
}

export function markOf(kit: Kit, role: Role, name: string, place: Place): Child {
  const { part, props } = roleMarks[role]
  const mark = kit.part(part, { name, ...props }, place)
  return role === "origin"
    ? drawBlock({
        type: mark.type,
        name: mark.name,
        props: { ...mark.props, fills: [{ kind: "solid", color: { var: "text" } }] },
      })
    : mark
}

const listed = (names: readonly string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)!}`

export function keyOf(
  sites: readonly { readonly name: string; readonly type: Role; readonly technology: string }[],
  services: ReadonlyMap<string, string>,
  { side, width, lit }: { readonly side: SizeName; readonly width: SizeName; readonly lit: number },
  kit: Kit,
  litInto: readonly string[] = [],
): LayoutFrame {
  const gap = "{space.100}"
  const of = (role: Role) => sites.filter(({ type }) => type === role)
  const where = (role: Role) => listed(of(role).map(({ name }) => name.trim()))
  const tech = (role: Role) => {
    const named = [...new Set(of(role).map(({ technology }) => technology.trim()))]
    return named.length === 1 && named[0] !== "" ? `${named[0]!} ` : ""
  }
  const words: Readonly<Record<Role, string>> = {
    viewer: `Viewers in ${where("viewer")}`,
    pop: `${tech("pop")}points of presence in ${where("pop")}`,
    "regional-cache": `Regional cache in ${where("regional-cache")}`,
    origin: `${tech("origin")}origin in ${where("origin")}`,
  }
  const row = (role: Role): LayoutFrame => ({
    type: "frame",
    name: `Key: ${role}`,
    props: { sizing: { w: "fill", h: "hug" }, layout: { mode: "row", align: "center-left", gap, padding: flat } },
    children: [
      markOf(kit, role, `Key mark: ${role}`, { box: { ...box, w: side, h: side }, sizing: { w: "fixed", h: "fixed" } }),
      kit.part(
        "label",
        {
          name: `Key words: ${role}`,
          text: words[role].replace(/^./u, (first) => first.toUpperCase()),
          size: "caption",
        },
        { sizing: { w: "fill", h: "hug" } },
      ),
    ],
  })
  const group = (heading: string, members: readonly Role[]): readonly Child[] => {
    const present = members.filter((role) => of(role).length > 0)
    return present.length === 0
      ? []
      : [
          kit.part("label", { name: `Key heading: ${heading}`, text: heading, size: "subheading" }, { sizing: hug }),
          ...present.map(row),
        ]
  }
  const badges = [...services].map(([glyph, name]): LayoutFrame => ({
    type: "frame",
    name: `Key service: ${glyph}`,
    props: { sizing: { w: "fill", h: "hug" }, layout: { mode: "row", align: "center-left", gap, padding: flat } },
    children: [
      serviceMark(`Sample service: ${glyph}`, glyph, side),
      kit.part(
        "label",
        { name: `Service name: ${glyph}`, text: name, size: "caption" },
        { sizing: { w: "fill", h: "hug" } },
      ),
    ],
  }))
  return {
    type: "frame",
    name: "Route key",
    props: {
      box: { ...box, w: width },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", align: "top-left", gap, padding: flat },
    },
    children: [
      ...group("Viewer requests", ["viewer", "pop"]),
      ...group("Cache misses", ["regional-cache", "origin"]),
      ...(litInto.length === 0
        ? []
        : [
            {
              type: "frame",
              name: "Key: lit legs",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "row", align: "center-left", gap, padding: flat },
              },
              children: [
                {
                  type: "frame",
                  name: "Key line slot",
                  props: {
                    box: { ...box, w: side, h: side },
                    sizing: { w: "fixed", h: "fixed" },
                    layout: { mode: "none" },
                  },
                  children: [
                    drawBlock({
                      type: "shape",
                      name: "Key lit line",
                      props: {
                        box: { ...box, y: kit.number(side) / 2 - lit / 2, w: side, h: lit },
                        sizing: { w: "fixed", h: "fixed" },
                        geometry: { kind: "rect" },
                        fills: [{ kind: "solid", color: { var: "accent1" } }],
                      },
                    }),
                  ],
                },
                kit.part(
                  "label",
                  { name: "Key words: lit legs", text: `Legs into ${listed(litInto)}`, size: "caption" },
                  { sizing: { w: "fill", h: "hug" } },
                ),
              ],
            } satisfies LayoutFrame,
          ]),
      ...(badges.length === 0
        ? []
        : [
            {
              type: "frame",
              name: "Service key",
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "column", align: "top-left", gap, padding: flat },
              },
              children: badges,
            } satisfies LayoutFrame,
          ]),
    ],
  }
}
