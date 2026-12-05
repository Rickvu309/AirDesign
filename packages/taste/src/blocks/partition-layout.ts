import { drawBlock, type LayoutFrame, type Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 }
const rect = (h: number) => ({ x: 0, y: 0, w: 0, h, rotation: 0, flipH: false, flipV: false })
const flow = { w: "fill", h: "hug" } as const
const band = (h: number): Place => ({ box: rect(h), sizing: { w: "fill", h: "fixed" } })

type Cell = { readonly label: string; readonly key: string; readonly group: number; readonly load: string }
type Shard = {
  readonly name: string
  readonly key: string
  readonly icon: string
  readonly rows: readonly string[]
  readonly load: string
}
type Partition = {
  readonly title: string
  readonly scope: string
  readonly keyWords: string
  readonly width: number
  readonly axis: readonly Cell[]
  readonly groups: readonly Shard[]
  readonly marked: boolean
}
type PartitionSizes = {
  readonly side: number
  readonly captionH: number
  readonly cellH: number
  readonly gap: number
  readonly divider: number
  readonly right: number
  readonly laneStart: number
  readonly laneStep: number
  readonly titleH: number
  readonly bandH: number
}

function endOf(label: string, side: "left" | "right", room: number, kit: Kit) {
  const bounds = label.replace(/^bucket\s+/iu, "").split(/\s*[–—]\s*|\s+-\s+/u)
  const value = bounds[side === "left" ? 0 : 1]?.trim() ?? ""
  return bounds.length === 2 && value !== "" && kit.labelSize(value, "caption").w <= room
    ? value
    : side === "left"
      ? "Start"
      : "End"
}

function shard({ name, key, icon, rows, load }: Shard, right: number, kit: Kit) {
  const group = kit.part(
    "boundary",
    { name, outline: "zone", icon, emphasis: load === "" ? "default" : "emphasised" },
    {
      sizing: flow,
      children: [
        ...rows.map((text, index) =>
          kit.part(
            "label",
            {
              name: `${key} replica row ${String(index + 1)}`,
              text,
              size: "caption",
            },
            { sizing: flow },
          ),
        ),
        ...(load === ""
          ? []
          : [
              kit.part(
                "label",
                {
                  name: "Hot shard",
                  text: `**Hot** · ${load}`,
                  size: "caption",
                  emphasis: "emphasised",
                },
                { sizing: flow },
              ),
            ]),
      ],
    },
  )
  return {
    ...group,
    children: (group.children ?? []).map((child) =>
      child.name === `${name} parts`
        ? {
            ...child,
            props: {
              ...child.props,
              sizing: flow,
              layout: { mode: "column" as const, gap: 0, padding: { ...flat, r: right }, align: "top-left" as const },
            },
          }
        : child,
    ),
  }
}

function assignment(
  kit: Kit,
  {
    name,
    from,
    to,
    port,
    lane,
  }: {
    name: string
    from: string
    to: string
    port: number
    lane: number
  },
) {
  const mark = kit.part("arrow", { name, from, to, direction: "down", emphasis: "emphasised" })
  const geometry = mark.props?.geometry
  if (
    typeof geometry !== "object" ||
    geometry.kind !== "line" ||
    !("end" in geometry) ||
    typeof geometry.end !== "object" ||
    !("node" in geometry.end)
  )
    throw new Error("A partition assignment needs line geometry and a shard")
  return drawBlock({
    type: mark.type,
    name,
    props: {
      ...mark.props,
      geometry: { ...geometry, end: { ...geometry.end, along: port }, channels: [{ axis: "y", at: lane }] },
    },
  })
}

export function partitionLayout(
  { title, scope, keyWords, width, axis, groups, marked }: Partition,
  { side, captionH, cellH, gap, divider, right, laneStart, laneStep, titleH, bandH }: PartitionSizes,
  kit: Kit,
): LayoutFrame {
  const cellW = (width - (axis.length - 1) * divider) / axis.length
  const groupW = (width - (groups.length - 1) * gap) / groups.length
  const inset = kit.number("{space.100}")
  const endpointRoom = cellW / 2 - 2 * inset

  const keySpace: LayoutFrame = {
    type: "frame",
    name: "Key space",
    props: {
      sizing: flow,
      layout: {
        mode: "grid",
        columns: [{ fr: 1 }],
        rows: [{ px: cellH }, { px: bandH }, "hug"],
        gap: 0,
        padding: flat,
      },
    },
    children: [
      {
        type: "frame",
        name: "Bucket strip",
        props: {
          ...band(cellH),
          cell: { row: 0, col: 0 },
          layout: { mode: "row", gap: divider, padding: flat, align: "center-center" },
        },
        children: axis.map(({ label, key, load }) =>
          kit.part(
            "node",
            { name: `Range: ${key}`, treatment: "card", emphasis: load === "" ? "default" : "emphasised" },
            {
              ...band(cellH),
              layout: { mode: "column", gap: 0, padding: { ...flat, l: inset, r: inset }, align: "center-center" },
              children: [
                kit.part(
                  "label",
                  {
                    name: "Interval",
                    text: load === "" ? `**${label}**` : `**${label}**\n${load}`,
                    size: "caption",
                    align: "center",
                    alignV: "center",
                  },
                  band(cellH),
                ),
              ],
            },
          ),
        ),
      },
      {
        type: "frame",
        name: "Key-space ends",
        props: {
          ...band(captionH),
          cell: { row: 1, col: 0 },
          layout: { mode: "row", gap: 0, padding: flat, align: "top-left" },
        },
        children: [
          kit.part(
            "label",
            {
              name: "First key",
              text: endOf(axis[0]!.label, "left", endpointRoom, kit),
              size: "caption",
              emphasis: "muted",
            },
            band(captionH),
          ),
          kit.part(
            "label",
            {
              name: "Last key",
              text: endOf(axis.at(-1)!.label, "right", endpointRoom, kit),
              size: "caption",
              emphasis: "muted",
              align: "right",
            },
            band(captionH),
          ),
        ],
      },
      {
        type: "frame",
        name: "Shards",
        props: {
          sizing: flow,
          cell: { row: 2, col: 0 },
          layout: { mode: "row", gap, padding: flat, align: "top-center" },
        },
        children: groups.map((group) => shard(group, right, kit)),
      },
      ...axis.map((cell, index) => {
        const peers = axis.filter(({ group }) => group === cell.group)
        const port = (peers.indexOf(cell) + 1) / (peers.length + 1)
        const source = index * (cellW + divider) + cellW / 2
        const target = cell.group * (groupW + gap) + port * groupW
        const level = source < target ? axis.length - index - 1 : index
        return assignment(kit, {
          name: `Assign ${cell.key}`,
          from: `Range: ${cell.key}`,
          to: groups[cell.group]!.name,
          port,
          lane: cellH + laneStart + level * laneStep,
        })
      }),
    ],
  }
  return {
    type: "frame",
    name: "Data partitioning",
    props: {
      box: { ...rect(0), w: "{layout.region.body.w}", h: "{layout.region.body.h}" },
      sizing: { w: "fixed", h: "fixed" },
      layout: {
        mode: "column",
        gap: "{gap.related}",
        align: "center-center",
        padding: { ...flat, l: side, r: side },
      },
    },
    children: [
      {
        type: "frame",
        name: "Heading",
        props: { sizing: flow, layout: { mode: "column", gap: 0, padding: flat, align: "top-center" } },
        children: [
          ...(title === ""
            ? []
            : [kit.part("label", { name: "Finding", text: title, size: "heading", align: "center" }, band(titleH))]),
          ...(scope === ""
            ? []
            : [
                kit.part(
                  "label",
                  { name: "Scope", text: scope, size: "caption", align: "center", emphasis: "muted" },
                  band(captionH),
                ),
              ]),
          kit.part(
            "label",
            { name: "Partition key and strategy", text: keyWords, size: "caption", align: "center" },
            band(Math.max(captionH, kit.labelSize(keyWords, "caption", width).h)),
          ),
        ],
      },
      keySpace,
      kit.part(
        "legend",
        {
          name: "Mapping and replica key",
          entries: [
            { part: "arrow", words: "Key-to-shard assignment", props: { emphasis: "emphasised" } },
            { part: "swatch", words: "Shard and its replicas", props: { mark: "group" } },
            ...(marked ? [{ part: "swatch", words: "Hot spot", props: { mark: "path" } }] : []),
          ],
          sampleSize: "diagram",
        },
        band(captionH),
      ),
    ],
  }
}
