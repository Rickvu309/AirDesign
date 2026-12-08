import { drawBlock, type LayoutFrame } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import type { LegendEntry } from "../../../parts/legend.js"
import { flat, hug } from "../../../families/maps/map.js"

export const roles = ["viewer", "pop", "regional-cache", "origin"] as const
export type Role = (typeof roles)[number]

const box = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const

const roleNames: Readonly<Record<Role, string>> = {
  viewer: "Viewer",
  pop: "Point of presence (CloudFront)",
  "regional-cache": "Regional edge cache",
  origin: "Origin (Amazon S3)",
}
export const nextRoles = {
  viewer: ["pop"],
  pop: ["regional-cache", "origin"],
  "regional-cache": ["origin"],
  origin: [],
} satisfies Record<Role, readonly Role[]>

export const roleMarks = {
  viewer: { part: "map-pin", props: { label: "" } },
  pop: { part: "point", props: { shape: "circle", fill: "ring" } },
  "regional-cache": { part: "point", props: { shape: "square", tone: "ink" } },
  origin: { part: "point", props: { shape: "diamond" } },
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

export function keyOf(
  present: ReadonlySet<Role>,
  fetch: boolean,
  services: ReadonlyMap<string, string>,
  { side, width }: { readonly side: SizeName; readonly width: SizeName },
  kit: Kit,
): LayoutFrame {
  const gap = "{space.100}"
  const entryOf = (role: Role): LegendEntry => ({ ...roleMarks[role], words: roleNames[role], key: `Key: ${role}` })
  const endpoints = roles.filter((role) => role !== "viewer" && present.has(role)).map(entryOf)
  const paths: LegendEntry[] = [{ part: "arrow", words: "Viewer request", props: { emphasis: "emphasised" } }]
  if (fetch) paths.push({ part: "arrow", words: "Cache-miss fetch", props: { message: "reply" } })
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
      kit.part(
        "legend",
        { name: "Viewer key", entries: [entryOf("viewer")], flow: "column", sampleSize: "native", spacing: "chart" },
        { sizing: hug },
      ),
      kit.part(
        "legend",
        { name: "Endpoint key", entries: endpoints, flow: "column", sampleSize: "cell", spacing: "chart" },
        { sizing: hug },
      ),
      kit.part(
        "legend",
        {
          name: "Path key",
          entries: paths,
          flow: "column",
          sampleSize: "diagram",
          spacing: "chart",
        },
        { sizing: hug },
      ),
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
