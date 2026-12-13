import {
  drawBlock,
  type LayoutFrame,
  type Place,
  columnFrame,
  gridFrame,
  noPadding,
  rowFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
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
  const bounds = label.replace(/^bucket\s+/iu, "").split(/(?:(?<!\s)\s+)?[\u2013\u2014]\s*|(?<!\s)\s+-\s+/u)
  const value = bounds[side === "left" ? 0 : 1]?.trim() ?? ""
  return bounds.length === 2 && value !== "" && kit.labelSize(value, "caption").w <= room
    ? value
    : side === "left"
      ? "Start"
      : "End"
}

function shard({ name, key, rows, load }: Shard, right: number, kit: Kit) {
  const inset = kit.number("{part.boundary.zone.inset}")
  return drawBlock({
    type: "frame",
    name,
    props: {
      sizing: flow,
      radius: "{radius.card}",
      fills: [{ kind: "solid", color: { var: "background2" } }],
      ...(load === ""
        ? {}
        : {
            strokes: [{ kind: "solid", color: { var: "accent1" } }],
            stroke: { weight: kit.number("{sizing.dataPartitioning.lit}"), align: "inside", dash: "solid" },
          }),
      layout: {
        mode: "column",
        gap: kit.number("{space.050}"),
        padding: { t: inset, r: inset + right, b: inset, l: inset },
        align: "top-left",
      },
    },
    children: [
      kit.part("label", { name: `${key} name`, text: name, size: "heading-compact" }, { sizing: flow }),
      ...rows.map((text, index) =>
        kit.part(
          "label",
          { name: `${key} replica row ${String(index + 1)}`, text, size: "secondary" },
          { sizing: flow },
        ),
      ),
      ...(load === ""
        ? []
        : [
            kit.part(
              "label",
              { name: "Hot shard", text: `**Hot:** ${load}`, size: "caption", emphasis: "emphasised" },
              { sizing: flow },
            ),
          ]),
    ],
  })
}

function assignment(
  kit: Kit,
  {
    name,
    from,
    to,
    port,
    lane,
    lit,
    straight,
  }: {
    name: string
    from: string
    to: string
    port: number
    lane: number
    lit: boolean
    straight: boolean
  },
) {
  const mark = kit.part("arrow", { name, from, to, direction: "down", emphasis: lit ? "emphasised" : "default" })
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
      geometry: straight
        ? { ...geometry, route: "straight", end: { ...geometry.end, along: port } }
        : { ...geometry, end: { ...geometry.end, along: port }, channels: [{ axis: "y", at: lane }] },
      ...(lit && typeof mark.props?.stroke === "object"
        ? { stroke: { ...mark.props.stroke, weight: kit.number("{sizing.dataPartitioning.lit}") } }
        : {}),
    },
  })
}

export function partitionLayout(
  { title, scope, keyWords, width, axis, groups }: Partition,
  { side, captionH, cellH, gap, divider, right, laneStart, laneStep, titleH, bandH }: PartitionSizes,
  kit: Kit,
): LayoutFrame {
  const cellW = (width - (axis.length - 1) * divider) / axis.length
  const groupW = (width - (groups.length - 1) * gap) / groups.length
  const inset = kit.number("{space.100}")
  const endpointRoom = cellW / 2 - 2 * inset

  const bigLoad = kit.number("{sizing.dataPartitioning.range.big}")
  const slack = kit.number("{sizing.dataPartitioning.slack}")
  const share = kit.number("{sizing.dataPartitioning.share}")
  const firstEnd = endOf(axis[0]!.label, "left", endpointRoom, kit)
  const lastEnd = endOf(axis.at(-1)!.label, "right", endpointRoom, kit)
  const printed = firstEnd !== "Start" && lastEnd !== "End"
  const keySpace: LayoutFrame = gridFrame(
    "Key space",
    { sizing: flow, columns: [{ fr: 1 }], rows: [{ px: cellH }, { px: bandH }, "hug"] },
    [
      {
        type: "frame",
        name: "Bucket strip",
        props: {
          ...band(cellH),
          cell: { row: 0, col: 0 },
          layout: { mode: "row", gap: divider, padding: noPadding, align: "center-center" },
        },
        children: axis.map(({ label, key, load }) =>
          drawBlock({
            type: "frame",
            name: `Range: ${key}`,
            props: {
              ...band(cellH),
              fills: [{ kind: "solid", color: { var: load === "" ? "background2" : "background" } }],
              ...(load === ""
                ? {}
                : {
                    strokes: [{ kind: "solid", color: { var: "accent1" } }],
                    stroke: { weight: kit.number("{stroke.regular}"), align: "inside", dash: "solid" },
                  }),
              layout: { mode: "column", gap: 0, padding: { ...noPadding, l: inset, r: inset }, align: "center-center" },
            },
            children: [
              kit.part(
                "label",
                {
                  name: "Interval",
                  text: label,
                  size:
                    kit.labelSize(`**${label}**`, "body2").w * share <= cellW - 2 * inset - slack && cellH >= bigLoad
                      ? "subheading"
                      : "small",
                  align: "center",
                },
                { sizing: { w: "fill", h: "hug" } },
              ),
              ...(load === ""
                ? []
                : [
                    kit.part(
                      "label",
                      {
                        name: "Load",
                        text: load,
                        size:
                          kit.labelSize(`**${load}**`, "heading").w * share <= cellW - 2 * inset - slack &&
                          cellH >= bigLoad
                            ? "heading"
                            : kit.labelSize(`**${load}**`, "body2").w * share <= cellW - 2 * inset - slack &&
                                cellH >= bigLoad
                              ? "subheading"
                              : "small",
                        align: "center",
                        emphasis: "emphasised",
                      },
                      { sizing: { w: "fill", h: "hug" } },
                    ),
                  ]),
            ],
          }),
        ),
      },
      {
        type: "frame",
        name: "Key-space ends",
        props: {
          ...band(captionH),
          cell: { row: 1, col: 0 },
          layout: { mode: "row", gap: 0, padding: noPadding, align: "top-left" },
        },
        children: printed
          ? []
          : [
              kit.part(
                "label",
                {
                  name: "First key",
                  text: firstEnd,
                  size: "caption",
                  emphasis: "muted",
                },
                band(captionH),
              ),
              kit.part(
                "label",
                {
                  name: "Last key",
                  text: lastEnd,
                  size: "caption",
                  emphasis: "muted",
                  align: "right",
                },
                band(captionH),
              ),
            ],
      },
      rowFrame(
        "Shards",
        { sizing: flow, cell: { row: 2, col: 0 }, gap, align: "top-center" },
        groups.map((group) => shard(group, right, kit)),
      ),
      ...axis.map((cell, index) => {
        const peers = axis.filter(({ group }) => group === cell.group)
        const source = index * (cellW + divider) + cellW / 2
        const shardX = cell.group * (groupW + gap)
        const below = source >= shardX + inset && source <= shardX + groupW - inset
        const port = below ? (source - shardX) / groupW : (peers.indexOf(cell) + 1) / (peers.length + 1)
        const target = shardX + port * groupW
        const level = source < target ? axis.length - index - 1 : index
        return assignment(kit, {
          name: `Assign ${cell.key}`,
          from: `Range: ${cell.key}`,
          to: groups[cell.group]!.name,
          port,
          lane: cellH + laneStart + level * laneStep,
          lit: cell.load !== "" || groups[cell.group]!.load !== "",
          straight: below,
        })
      }),
    ],
  )
  return columnFrame(
    "Data partitioning",
    {
      box: { ...rect(0), w: "{layout.region.body.w}", h: "{layout.region.body.h}" },
      sizing: { w: "fixed", h: "fixed" },
      gap: "{gap.related}",
      align: "center-center",
      padding: { ...noPadding, l: side, r: side },
    },
    [
      columnFrame("Heading", { sizing: flow, align: "top-left" }, [
        ...(title === ""
          ? []
          : [kit.part("label", { name: "Finding", text: title, size: "heading-compact" }, band(titleH))]),
        ...(scope === ""
          ? []
          : [kit.part("label", { name: "Scope", text: scope, size: "caption", emphasis: "muted" }, band(captionH))]),
        kit.part(
          "label",
          { name: "Partition key and strategy", text: keyWords, size: "caption" },
          band(Math.max(captionH, kit.labelSize(keyWords, "caption", width).h)),
        ),
      ]),
      keySpace,
    ],
  )
}
