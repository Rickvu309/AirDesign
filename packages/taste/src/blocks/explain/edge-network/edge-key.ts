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

const roleMarks = {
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

export function keyOf(
  sites: readonly { readonly name: string; readonly type: Role; readonly technology: string }[],
  services: ReadonlyMap<string, string>,
  { side, width }: { readonly side: SizeName; readonly width: SizeName },
  kit: Kit,
): LayoutFrame {
  const gap = "{space.100}"
  const of = (role: Role) => sites.filter(({ type }) => type === role)
  const many = (role: Role, one: string, more: string) => (of(role).length > 1 ? more : one)
  const tech = (role: Role) => {
    const named = [...new Set(of(role).map(({ technology }) => technology.trim()))]
    return named.length === 1 && named[0] !== "" ? `\n${named[0]!}` : ""
  }
  const words: Readonly<Record<Role, string>> = {
    viewer: many("viewer", "Viewer", "Viewers"),
    pop: `${many("pop", "Point of presence", "Points of presence")}${tech("pop")}`,
    "regional-cache": many("regional-cache", "Regional cache", "Regional caches"),
    origin: `${many("origin", "Origin", "Origins")}${tech("origin")}`,
  }
  const sample = { box: { ...box, w: side, h: side }, sizing: { w: "fixed", h: "fixed" } } as const
  const legend = (name: string, entries: readonly LegendEntry[], children: readonly Child[]) =>
    kit.part(
      "legend",
      { name, entries, flow: "column", sampleSize: "diagram" },
      { sizing: { w: "fill", h: "hug" }, children },
    )
  const group = (heading: string, members: readonly Role[]): readonly Child[] => {
    const present = members.filter((role) => of(role).length > 0)
    return present.length === 0
      ? []
      : [
          kit.part("label", { name: `Key heading: ${heading}`, text: heading, size: "subheading" }, { sizing: hug }),
          legend(
            `${heading} key`,
            present.map((role) => ({
              ...roleMarks[role],
              words: words[role].replace(/^./u, (first) => first.toUpperCase()),
              key: `Key: ${role}`,
              label: `Key words: ${role}`,
            })),
            present.map((role) => markOf(kit, role, `Key mark: ${role}`, sample)),
          ),
        ]
  }
  const badges = [...services]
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
      ...(badges.length === 0
        ? []
        : [
            legend(
              "Service key",
              badges.map(([glyph, name]) => ({
                part: "swatch",
                words: name,
                key: `Key service: ${glyph}`,
                label: `Service name: ${glyph}`,
              })),
              badges.map(([glyph]) => serviceMark(`Sample service: ${glyph}`, glyph, side)),
            ),
          ]),
    ],
  }
}
