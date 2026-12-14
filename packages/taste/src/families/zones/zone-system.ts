import { type Child, type LayoutFrame, type Place } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import type { StackRows } from "./zone-bands.js"
import type { Row, Sides } from "./zone-column-room.js"
import { tabbedField, zoneField, zonePerimeter, zoneRegion } from "./zone-field.js"
import type { Gutter } from "./zone-links.js"
import { solidZone } from "./zone-dashes.js"
import type { KeyFor } from "./zone-layout.js"

const flat = { t: 0, r: 0, b: 0, l: 0 }
const hugging = { w: "hug", h: "hug" } as const
const box = (w: number, h = 0) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const fixedWidth = (width: number): Place => ({ box: box(width), sizing: { w: "fixed", h: "hug" } })

export function zonedSystem(
  row: Row,
  cardsIn: (layer: string, offset?: number) => readonly Child[],
  keyFor: KeyFor,
  top: number,
  side: Sides,
  kit: Kit,
  grouping: "titled" | "band" | "compact",
  stacks?: StackRows,
  lone: ReadonlySet<string> = new Set(),
  fields = false,
  least = 0,
) {
  const inset = kit.number("{part.boundary.zone.inset}")
  const heading = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.gap}")
  const depthOf = ({ members }: Row): number =>
    Math.max(0, ...members.map(({ member, inner }) => (member.kind === "zone" ? 1 + depthOf(inner) : 0)))
  const deepest = depthOf(row)
  const room =
    fields && stacks === undefined && deepest > 0 ? Math.max(least, kit.number("{sizing.zoneService.fieldRoom}")) : 0
  const cardTop = Math.max(heading, deepest * (inset + heading)) + room
  const gutters = new Map<number, Gutter>()
  const columns = new Map<number, Gutter>()
  const zoneSides = new Map<string, Gutter>()
  const lay = (name: string, row: Row, depth: number, x: number, padding: typeof flat): LayoutFrame => {
    let left = x + padding.l
    const children = row.members.map(({ member, width, inner, bandInset }, index) => {
      const key = keyFor(member.name)
      const cell = { row: 0, col: index * 2 }
      const at = left
      const gap = row.gaps[index]
      left += width
      if (gap !== undefined) {
        gutters.set(member.high, { left, right: left + gap })
        left += gap
      }
      if (member.kind === "zone") {
        const tucked = Math.floor((width - inner.width - 2 * inset) / 2)
        zoneSides.set(member.name, { left: at, right: at + width })
        if (fields) {
          const nested = (row: Row): number =>
            Math.max(0, ...row.members.map((each) => (each.member.kind === "zone" ? 1 + nested(each.inner) : 0)))
          const within = nested(inner)
          const side = within >= 2 ? 0 : inset
          const even = Math.floor((width - inner.width - 2 * side) / 2)
          const held = {
            name: key,
            width,
            head: inset + heading,
            inset: side,
            place: { cell },
            content: lay(`${key} holds`, inner, depth + 1, at + side, { ...flat, l: even, r: even, b: bandInset }),
          }
          return within === 0 ? zoneField(kit, held) : within === 1 ? zonePerimeter(kit, held) : zoneRegion(kit, held)
        }
        return solidZone(
          kit.part(
            "boundary",
            { name: key, outline: "zone", icon: member.icon },
            {
              ...fixedWidth(width),
              cell,
              children: [
                lay(`${key} holds`, inner, depth + 1, at + inset, { ...flat, l: tucked, r: tucked, b: bandInset }),
              ],
            },
          ),
        )
      }
      const cardLeft = at + (width - inner.width) / 2
      columns.set(member.low, { left: cardLeft, right: cardLeft + inner.width })
      const lower = cardTop - depth * (inset + heading) - (depth === 0 ? heading : 0)
      const position =
        stacks === undefined
          ? ({
              ...fixedWidth(inner.width),
              layout: {
                mode: "column",
                gap:
                  grouping === "band"
                    ? 2 * kit.number("{sizing.zoneService.rowGap}") + least
                    : least > 0
                      ? kit.number(grouping === "compact" ? "{gap.related}" : "{gap.group}") + least
                      : kit.space(grouping === "compact" ? "{gap.related}" : "{gap.group}"),
                padding: { ...flat, t: depth === 0 ? 0 : lower, b: depth === 0 ? 0 : room },
                align: "top-left",
              },
            } satisfies Place)
          : ({
              box: { ...box(inner.width, stacks.height + (depth === 0 ? 0 : lower)) },
              sizing: { w: "fixed", h: "fixed" },
            } satisfies Place)
      const column: LayoutFrame = {
        type: "frame",
        name: `${key} cards`,
        props: {
          ...position,
          ...(depth === 0 ? {} : { cell }),
        },
        children: cardsIn(member.name, depth === 0 ? 0 : lower),
      }
      if (depth > 0) return column
      return {
        type: "frame",
        name: `${key} column`,
        props: {
          ...fixedWidth(width),
          cell,
          layout: { mode: "column", gap: 0, padding: { ...flat, t: lower }, align: "top-left" },
        },
        children: [
          grouping === "band"
            ? tabbedField(kit, { name: key, width, content: column, bare: lone.has(member.name) })
            : kit.part(
                "boundary",
                { name: key, outline: grouping === "titled" ? "titled" : "band" },
                { ...fixedWidth(width), children: [column] },
              ),
        ],
      } satisfies LayoutFrame
    })
    return {
      type: "frame",
      name,
      props: {
        sizing: hugging,
        layout: {
          mode: "grid",
          columns: row.members.flatMap(({ width }, index) => {
            const gap = row.gaps[index]
            return gap === undefined ? [{ px: width }] : [{ px: width }, { px: gap }]
          }),
          rows: ["hug"],
          gap: 0,
          padding,
        },
      },
      children,
    }
  }
  return {
    child: lay(stacks?.bands.length ? "System columns" : "System", row, 0, 0, { ...flat, ...side, t: top }),
    gutters,
    columns,
    zoneSides,
    cardTop: top + cardTop,
  }
}
