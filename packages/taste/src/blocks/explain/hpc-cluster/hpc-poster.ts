import type { Kit } from "../../../parts/index.js"
import { BlockPropertyError } from "../../../tree/index.js"
import type { Partition, Role } from "./hpc-parts.js"

type Refuse = (field: string, note: string) => never
type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Form = "poster" | "compact"
type Tile = {
  readonly key: string
  readonly form: Form
  readonly name: string
  readonly role: string
  readonly technology: string
  readonly icon: string
  readonly state: "path" | "plain"
  readonly x: number
  readonly y: number
  readonly side: number
  readonly width: number
  readonly beside?: { readonly at: "right"; readonly top: number }
}

const graphics = /\bGPUs?\b|\bgraphics\b/i
const scheduler = /\bschedul|\bslurm\b|\bpbs\b|\blsf\b|\bworkload manager\b|\bresource manager\b/i

const nodesOf = (nodes: string) =>
  `${nodes.trim().replace(/(?:(?<!\s)\s+)?[–-]\s*/, "–")} ${nodes.trim() === "1" ? "node" : "nodes"}`

type Input = Parameters<typeof sheetOf>[0]

export function hpcSheet(input: Input, kit: Kit, split: Refuse) {
  try {
    return sheetOf(input, kit, split, "poster")
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    return sheetOf(input, kit, split, "compact")
  }
}

function sheetOf(
  {
    access,
    partitions,
    storage,
    fabric,
    most,
  }: {
    readonly access: readonly Role[]
    readonly partitions: readonly Partition[]
    readonly storage: readonly Role[]
    readonly fabric: string
    readonly most: number
  },
  kit: Kit,
  split: Refuse,
  form: Form,
) {
  const roleStyle = form === "poster" ? "body2" : "caption"
  const W = kit.number("{sizing.zonePoster.w}")
  const H = kit.number("{sizing.zonePoster.h}")
  const pad = kit.number("{space.300}")
  const near = kit.number("{space.200}")
  const gap = kit.number("{space.100}")
  const tall = Math.ceil(kit.labelSize("**Hg**", "caption").h) + kit.number("{space.025}")
  const side = kit.number("{space.1200}")
  const slack = kit.number("{sizing.zoneService.slack}")
  const columns = Math.ceil(most / 2) + 1
  const colW = W / columns
  const lines = (words: readonly string[]) => words.filter((each) => each.trim() !== "")
  const textOf = (name: string, role: string, technology: string, width: number) =>
    Math.ceil(
      kit.labelSize(`**${name}**`, width < kit.number("{sizing.zoneService.narrow}") ? "body2" : "body", width).h,
    ) +
    lines(role.split("\n")).reduce((sum, each) => sum + Math.ceil(kit.labelSize(each, roleStyle, width).h), 0) +
    lines([technology]).reduce((sum, each) => sum + Math.ceil(kit.labelSize(each, "caption", width).h), 0)
  const widthOf = (name: string, role: string, technology: string, room: number) =>
    Math.min(
      room,
      Math.ceil(
        Math.max(
          kit.labelSize(`**${name}**`, "body").w,
          ...lines(role.split("\n")).map((each) => kit.labelSize(each, roleStyle).w),
          ...lines([technology]).map((each) => kit.labelSize(each, "caption").w),
        ) * slack,
      ),
    )
  const schedulerAt = Math.max(
    0,
    access.findIndex(({ name, type }) => scheduler.test(`${name} ${type}`)),
  )
  const accessColumn = (at: number) => (at <= 1 ? at : columns - 1 - (access.length - 1 - at))
  const accessTiles = access.map(({ name, type, technology, does, icon = "" }, at): Tile => {
    const kind = technology.trim() === "" ? type.trim() : `${type.trim()}, ${technology.trim()}`
    const width = widthOf(name.trim(), does.trim(), kind, Math.floor(colW - 2 * pad))
    return {
      key: name.trim(),
      form,
      name: name.trim(),
      role: does.trim(),
      technology: kind,
      icon,
      state: "plain",
      x: Math.round(colW * accessColumn(at) + colW / 2),
      y: 0,
      side,
      width,
    }
  })
  const accessLow = Math.max(
    ...accessTiles.map((tile) => tile.y + side + gap + textOf(tile.name, tile.role, tile.technology, tile.width)),
  )
  const rows = partitions.length <= columns - 1 ? 1 : 2
  const across = Math.ceil(partitions.length / rows)
  const deep = Math.max(rows, storage.length)
  const top = accessLow + 2 * tall
  const ring = kit.number("{space.300}")
  const room = Math.floor(colW - side - near - 2 * pad - ring)
  const placed = (
    name: string,
    role: string,
    technology: string,
    icon: string,
    column: number,
    row: number,
    lit: boolean,
  ) => {
    const width = widthOf(name, role, technology, room)
    return { name, role, technology, icon, column, row, lit, width, text: textOf(name, role, technology, width) }
  }
  const computed = partitions.map(({ name, nodes, technology, does, icon = "" }, at) =>
    placed(
      name.trim(),
      `${nodesOf(nodes)}\n${does.trim()}`,
      technology.trim(),
      icon,
      Math.floor(at / rows),
      at % rows,
      graphics.test(`${name} ${technology} ${does}`),
    ),
  )
  const stored = storage.map(({ name, type, technology, does, icon = "" }, at) =>
    placed(
      name.trim(),
      does.trim(),
      technology.trim() === "" ? type.trim() : technology.trim(),
      icon,
      columns - 1,
      at,
      false,
    ),
  )
  const rowH = Math.max(side, ...[...computed, ...stored].map(({ text }) => text)) + pad + kit.number("{space.150}")
  const fieldTop = top + tall / 2 + pad + (computed.some(({ lit: shining }) => shining) ? tall : 0)
  const height = deep * rowH
  const bottom = fieldTop + height + pad
  const fabricTop = bottom + pad
  if (fabricTop + tall + kit.number("{space.150}") > H)
    split(
      "partitions",
      `the partitions need ${String(Math.ceil(fabricTop + tall + kit.number("{space.150}")))} px of height and the poster has ${String(H)} px`,
    )
  const shared = (count: number, row: number) => fieldTop + (height * (2 * row + 1)) / (2 * count)
  const tileOf = (each: ReturnType<typeof placed>, count: number): Tile => {
    const center = shared(count, each.row)
    return {
      key: each.name,
      form,
      name: each.name,
      role: each.role,
      technology: each.technology,
      icon: each.icon,
      state: each.lit ? "path" : "plain",
      x: Math.round(colW * each.column + 2 * pad + side / 2),
      y: Math.round(center - side / 2),
      side,
      width: each.width,
      beside: { at: "right", top: Math.round(center - each.text / 2) },
    }
  }
  const tiles = [
    ...accessTiles,
    ...computed.map((each) => tileOf(each, rows)),
    ...stored.map((each) => tileOf(each, storage.length)),
  ]
  const box = (from: number, to: number, y: number, h: number): Rect => ({
    x: colW * from + pad / 2,
    y,
    w: colW * (to - from + 1) - pad,
    h,
  })
  const lit = computed.filter(({ lit: shining }) => shining)
  const litColumns = [...new Set(lit.map(({ column }) => column))]
  const litGroup =
    lit.length > 0 && litColumns.length === 1
      ? [
          {
            key: "Graphics processing units (GPUs)",
            members: lit.map(({ name }) => name),
            box: {
              x: colW * litColumns[0]! + pad,
              y: Math.min(...lit.map((each) => shared(rows, each.row) - each.text / 2)) - pad,
              w: colW - 2 * pad,
              h:
                Math.max(...lit.map((each) => shared(rows, each.row) + each.text / 2)) -
                Math.min(...lit.map((each) => shared(rows, each.row) - each.text / 2)) +
                pad +
                kit.number("{space.150}"),
            },
            look: "lit" as const,
            label: "Graphics processing units (GPUs)",
          },
        ]
      : []
  const compute = { key: "Compute zone: Slurm partitions", label: "Compute: Slurm partitions" }
  const scheduled = accessTiles[schedulerAt]!
  const computeBox = box(0, Math.max(0, across - 1), top, bottom - top)
  const fabricBox = { x: pad / 2, y: fabricTop, w: W - pad, h: tall + kit.number("{space.150}") }
  const fabricKey = `${fabric.trim()} connects all nodes and storage`
  const tap = (key: string, box: Rect) => ({
    from: key,
    to: fabricKey,
    look: "plain" as const,
    does: "",
    over: "",
    direction: "down" as const,
    along: [1 / 2, (box.x + box.w / 2 - fabricBox.x) / fabricBox.w] as const,
    words: { x: 0, y: 0, side: "center" as const },
  })
  return {
    kind: "sheet" as const,
    w: W,
    h: H,
    tiles,
    groups: [
      {
        key: compute.key,
        members: computed.map(({ name }) => name),
        box: computeBox,
        look: "outline" as const,
        label: compute.label,
      },
      {
        key: "Storage zone",
        members: stored.map(({ name }) => name),
        box: box(columns - 1, columns - 1, top, bottom - top),
        look: "outline" as const,
        label: "Storage",
      },
      ...litGroup,
      { key: fabricKey, members: [], box: fabricBox, look: "field" as const, label: fabricKey, ink: "text" as const },
    ],
    routes: [
      tap(compute.key, computeBox),
      tap("Storage zone", box(columns - 1, columns - 1, top, bottom - top)),
      ...accessTiles
        .filter((_, at) => at < schedulerAt)
        .map((tile) => ({
          from: tile.key,
          to: scheduled.key,
          look: "plain" as const,
          does: "Sends jobs",
          over: "",
          direction: "right" as const,
          along: [1 / 2, 1 / 2] as const,
          words: { x: (tile.x + scheduled.x) / 2, y: side / 2, side: "center" as const },
        })),
      {
        from: scheduled.key,
        to: compute.key,
        look: "plain" as const,
        does: "Allocates nodes in each partition",
        over: "",
        direction: "down" as const,
        along: [1 / 2, (scheduled.x - computeBox.x) / computeBox.w] as const,
        ends: [`${scheduled.key} words`, compute.key] as const,
        words: { x: scheduled.x + near, y: (accessLow + top) / 2 + tall / 2, side: "right" as const },
      },
    ],
    notes: [],
  }
}
