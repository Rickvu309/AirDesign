import { drawBlock, type Child, type LayoutFrame, type Place } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import type { LegendEntry } from "../../../parts/index.js"
import { flat } from "../../../families/maps/index.js"

export const roles = ["viewer", "pop", "regional-cache", "origin"] as const
export type Role = (typeof roles)[number]

const box = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const

export const roleWords: Readonly<Record<Role, string>> = {
  viewer: "Viewers",
  pop: "Point of presence",
  "regional-cache": "Regional cache",
  origin: "Origin",
}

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
      strokes: [{ kind: "solid", color: { var: "text2" } }],
      ...(glyph.startsWith("lucide/") ? { stroke: { weight: "{stroke.icon}", align: "center", dash: "solid" } } : {}),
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
  services: ReadonlyMap<string, string>,
  { side, width }: { readonly side: SizeName; readonly width: SizeName },
  kit: Kit,
): LayoutFrame {
  const badges = [...services]
  return {
    type: "frame",
    name: "Route key",
    props: {
      box: { ...box, w: badges.length === 0 ? 0 : width },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", align: "top-left", gap: "{space.100}", padding: flat },
    },
    children:
      badges.length === 0
        ? []
        : [
            kit.part(
              "legend",
              {
                name: "Service key",
                entries: badges.map(([glyph, name]) => ({
                  part: "swatch",
                  words: name,
                  key: `Key service: ${glyph}`,
                  label: `Service name: ${glyph}`,
                })),
                flow: "column",
                sampleSize: "diagram",
              },
              {
                sizing: { w: "fill", h: "hug" },
                children: badges.map(([glyph]) => serviceMark(`Sample service: ${glyph}`, glyph, side)),
              },
            ),
          ],
  }
}
