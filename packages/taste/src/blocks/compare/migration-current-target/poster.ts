import { counts } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { zonePosterPage } from "../../../families/zones/index.js"
import type { Appearance } from "./block.js"

export const poster = counts({ zones: 5, perZone: 1, panel: 5 })

type Refuse = (field: string, note: string) => never
type Row = { readonly id: string; readonly zone: string; readonly current?: Appearance; readonly target?: Appearance }

function rowsOf(zones: readonly string[], current: readonly Appearance[], target: readonly Appearance[]) {
  const rows: Row[] = []
  for (const zone of zones) {
    const here = (list: readonly Appearance[]) => list.filter((each) => each.zone.trim() === zone.trim())
    const ids = [...new Set([...here(current), ...here(target)].map(({ id }) => id.trim()))]
    for (const id of ids)
      rows.push({
        id,
        zone: zone.trim(),
        ...(current.find((each) => each.id.trim() === id) === undefined
          ? {}
          : { current: current.find((each) => each.id.trim() === id)! }),
        ...(target.find((each) => each.id.trim() === id) === undefined
          ? {}
          : { target: target.find((each) => each.id.trim() === id)! }),
      })
  }
  return rows.filter((row, at) => rows.findIndex((other) => other.id === row.id) === at)
}

export function migrationPoster(
  {
    title,
    zones,
    current,
    target,
    meanings,
  }: {
    readonly title: string
    readonly zones: readonly string[]
    readonly current: readonly Appearance[]
    readonly target: readonly Appearance[]
    readonly meanings: readonly string[]
  },
  refuse: Refuse,
  kit: Kit,
): LayoutFrame {
  const cut = (field: string, reason: string): never =>
    refuse(field, `${reason}. To fit it, split it by functional zone and repeat the aligned Current and Target layout`)
  return zonePosterPage(
    kit,
    "Migration current and target poster",
    [{ text: title, size: "heading" }],
    [],
    refuse,
    (room) => {
      const W = room.number("{sizing.zonePoster.w}")
      const H = room.number("{sizing.zonePoster.h}")
      const pad = room.number("{space.300}")
      const gap = room.number("{space.100}")
      const line = (size: number) =>
        Math.ceil(size * room.number("{sizing.migrationCurrentTarget.lineHeight}")) + room.number("{space.025}")
      const [small, name, change] = [
        line(room.number("{size.24}")),
        line(room.number("{size.32}")),
        line(room.number("{size.28}")),
      ]
      const rows = rowsOf(zones, current, target)
      const head = small + pad
      const tierW =
        Math.max(
          ...rows.map(({ zone, id }) =>
            Math.ceil(room.labelSize(`**${zone}, ID ${id}**`, "body2").w * room.number("{sizing.zoneService.slack}")),
          ),
        ) + pad
      const changeW =
        Math.max(
          ...rows.map((row) =>
            Math.ceil(room.labelSize(`**${(row.target ?? row.current)!.status.trim()}**`, "body2").w),
          ),
        ) +
        2 * pad
      const stateW = (W - 2 * pad - tierW - changeW) / 2
      const columnsEarly = [pad, pad + tierW, pad + tierW + stateW, pad + tierW + 2 * stateW].map(Math.round)
      const roomAt = (at: number) => (columnsEarly[at + 1] ?? W - pad) - columnsEarly[at]! - pad
      const slack = room.number("{sizing.zoneService.slack}")
      const oneLine = (part: Appearance | undefined, at: number) =>
        part === undefined ||
        (room.labelSize(`**${part.name.trim()}**`, "body").w +
          room.labelSize([part.type.trim(), part.technology.trim()].filter((each) => each !== "").join(", "), "caption")
            .w) *
          slack +
          gap <=
          roomAt(at)
      const flat =
        head + rows.length * (name + small + pad) + small + pad > H &&
        rows.every((row) => oneLine(row.current, 1) && oneLine(row.target, 2))
      const rowH = flat ? name + pad + gap : name + small + pad
      if (head + rows.length * rowH + small + pad > H)
        cut(
          "current",
          `these rows need ${String(head + rows.length * rowH + small + pad)} px of height and the poster has ${String(H)}`,
        )
      const columns = columnsEarly
      const widthAt = roomAt
      const cell = (
        key: string,
        text: string,
        at: number,
        y: number,
        look: { size: number; h: number; bold?: boolean; ink?: "text" | "text2" | "accent1" },
      ) => ({
        key,
        text,
        box: { x: columns[at]!, y, w: widthAt(at), h: look.h },
        size: look.size,
        bold: look.bold ?? false,
        ink: look.ink ?? ("text" as const),
      })
      const detail = ({ type, technology }: Appearance) =>
        [type.trim(), technology.trim()].filter((each) => each !== "").join(", ")
      const notes = [
        ...["Tier and ID", "Current", "Target", "Change"].map((words, at) =>
          cell(`Heading ${words}`, words, at, 0, {
            size: room.number("{size.24}"),
            h: small,
            bold: true,
            ink: "text2",
          }),
        ),
        ...rows.flatMap((row, index) => {
          const y = head + index * rowH + (pad + (flat ? gap : 0)) / 2
          const status = (row.target ?? row.current)!.status.trim()
          const state = (at: number, part: Appearance | undefined, label: string) => {
            if (part === undefined) return []
            const named = cell(`ID ${row.id} ${label} name`, part.name.trim(), at, y, {
              size: room.number("{size.32}"),
              h: name,
              bold: true,
            })
            const nameW = Math.ceil(
              room.labelSize(`**${part.name.trim()}**`, "body").w * room.number("{sizing.zoneService.slack}"),
            )
            return [
              flat ? { ...named, box: { ...named.box, w: nameW } } : named,
              flat
                ? {
                    ...cell(`ID ${row.id} ${label} technology`, detail(part), at, y + (name - small) / 2, {
                      size: room.number("{size.24}"),
                      h: small,
                      ink: "text2",
                    }),
                    box: {
                      x: columns[at]! + nameW + gap,
                      y: y + (name - small) / 2,
                      w: widthAt(at) - nameW - gap,
                      h: small,
                    },
                  }
                : cell(`ID ${row.id} ${label} technology`, detail(part), at, y + name, {
                    size: room.number("{size.24}"),
                    h: small,
                    ink: "text2",
                  }),
            ]
          }
          return [
            cell(
              `ID ${row.id} tier`,
              flat ? `${row.zone}, ID ${row.id}` : row.zone,
              0,
              y + (flat ? (name - change) / 2 : 0),
              { size: room.number("{size.28}"), h: change, bold: true },
            ),
            ...(flat
              ? []
              : [
                  cell(`ID ${row.id}`, `ID ${row.id}`, 0, y + name, {
                    size: room.number("{size.24}"),
                    h: small,
                    ink: "text2",
                  }),
                ]),
            ...state(1, row.current, "current"),
            ...state(2, row.target, "target"),
            cell(`ID ${row.id} change`, status, columns.length - 1, y + (name - change) / 2, {
              size: room.number("{size.28}"),
              h: change,
              bold: true,
              ink: "text",
            }),
          ]
        }),
      ]
      return {
        kind: "sheet" as const,
        w: W,
        h: head + rows.length * rowH + small + pad,
        tiles: [],
        routes: [],
        notes: [
          ...notes,
          cell("Change meanings", meanings.join(". "), 0, head + rows.length * rowH + pad, {
            size: room.number("{size.24}"),
            h: small,
            ink: "text2",
          }),
        ].map((note) => (note.key === "Change meanings" ? { ...note, box: { ...note.box, w: W - 2 * pad } } : note)),
        rules: [
          ...rows
            .slice(1)
            .map((_, index) => index + 1)
            .map((index) => ({ x: 0, y: head + index * rowH, w: W, h: 0 })),
        ],
      }
    },
  )
}
