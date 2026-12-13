import type { LayoutFrame } from "../../tree/index.js"
import { counts } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { type Channel, NoGutter } from "./rows-lanes.js"
import { rowsOnce } from "./rows-layout.js"
import { gutterLead, reorderable } from "./rows-order.js"
import { type ServiceWords, serviceFootprint, serviceSizes } from "../flows/index.js"
import { quote } from "../../tree/index.js"
import type { Zone, ZoneLink, ZonePart } from "../zones/index.js"

export type RowsLink = ZoneLink & { readonly dashed?: boolean; readonly emphasised?: boolean }

export type RowsInput = {
  readonly parts: readonly ZonePart[]
  readonly lit?: ReadonlySet<string>
  readonly fill?: number
  readonly fillHeight?: number | undefined
  readonly zones: readonly Zone[]
  readonly links: readonly RowsLink[]
  readonly limits: { readonly across: number; readonly cardWidth?: number }
  readonly gap: {
    readonly column: number
    readonly externalColumn?: number
    readonly row: number
    readonly people: number
    readonly side: number
    readonly label?: number
    readonly pad?: number
    readonly between?: number
    readonly labelRoom?: number
    readonly wideLabel?: number
    readonly spine?: number
  }
  readonly sideTop?: boolean
  readonly above?: boolean
  readonly snake?: boolean
  readonly upright?: boolean
  readonly plainTab?: boolean
  readonly roomy?: boolean
  readonly spines?: { readonly top?: string; readonly bottom?: string; readonly middle?: string }
  readonly refuse: (field: string, note: string) => never
}

export const person = ({ type }: ZonePart) => type.trim().toLowerCase() === "person"

export function bands(parts: readonly ZonePart[], zones: readonly Zone[], refuse: RowsInput["refuse"], above = false) {
  const names = new Set<string>()
  for (const { name, within } of zones) {
    const key = name.trim()
    if (key === "" || names.has(key)) refuse("zones", "give each boundary its own name")
    if (within?.trim()) refuse("zones", "put boundaries side by side and leave within empty")
    names.add(key)
  }
  for (const { name, type, does } of parts) {
    const key = name.trim()
    if (key === "" || names.has(key))
      refuse("elements", "give each part a name distinct from the other parts and boundaries")
    if (!type.trim() || !does.trim()) refuse("elements", `give ${quote(key)} a type and a short description`)
    names.add(key)
  }
  const enclosed = zones.map((zone) => {
    const members = parts.filter(({ layer }) => layer.trim() === zone.name.trim())
    if (members.length === 0) refuse("zones", `${quote(zone.name)} is empty. Put its parts in that boundary`)
    return { zone, members }
  })
  const outside = parts.filter(({ layer }) => !enclosed.some(({ zone }) => zone.name.trim() === layer.trim()))
  return above
    ? { enclosed, people: outside, side: [] }
    : { enclosed, people: outside.filter(person), side: outside.filter((part) => !person(part)) }
}

export function wordsOf({ name, does, technology }: ZonePart, kit: Kit): ServiceWords {
  const role = does.split("\n")[0]?.trim() ?? ""
  const told = [...does.split("\n").slice(1), technology]
    .map((line) => line.trim())
    .filter(Boolean)
    .join(", ")
  const level = kit.number("{sizing.rows.level}")
  return kit.number("{sizing.rows.short}") > 0
    ? { name, role: [role, told].filter(Boolean).join(", "), technology: "", short: true }
    : { name, role, technology: told, level }
}

export const besideTile = (kit: Kit) => {
  const { tile, gap } = serviceSizes(kit)
  return tile > 0 ? tile + gap : 0
}

export function cardHeight(part: ZonePart, width: number, kit: Kit, stacked = false) {
  const room = Math.max(1, (stacked ? width : width - besideTile(kit)) - kit.number("{space.050}"))
  return serviceFootprint(wordsOf(part, kit), kit, room, stacked).h
}

export function longestWord(parts: readonly ZonePart[], kit: Kit) {
  return Math.ceil(
    Math.max(
      ...parts.flatMap(({ name, does, technology }) => [
        ...name.split(/\s+/u).map((each) => kit.labelSize(`**${each}**`, "body").w),
        ...`${does} ${technology}`.split(/\s+/u).map((each) => kit.labelSize(each, "caption").w),
      ]),
    ),
  )
}

export function cardWidthOf(parts: readonly ZonePart[], kit: Kit, stacked = false) {
  if (parts.length === 0) return 0
  const text = Math.max(kit.number("{sizing.rows.text.w}"), longestWord(parts, kit))
  const most = stacked ? Math.max(text, serviceSizes(kit).tile) : besideTile(kit) + text
  return Math.min(
    most,
    Math.max(...parts.map((part) => serviceFootprint(wordsOf(part, kit), kit, undefined, stacked).w)),
  )
}

export type Laying = {
  readonly once: (input: RowsInput, kit: Kit) => Rows
  readonly word: (parts: readonly ZonePart[], kit: Kit) => number
}

export type Rows = {
  readonly child: LayoutFrame
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
  readonly width: number
  readonly height: number
  readonly icons: boolean
  readonly spread: number
  readonly rise: number
}

const spread = counts({ most: 3 })

function tiers(input: RowsInput, kit: Kit, { word: wordOf }: Laying): readonly Kit[] {
  const given = input.limits.cardWidth ?? kit.number("{sizing.serviceCard.w}")
  const tile = kit.number("{sizing.rows.tile}")
  const beside = tile > 0 ? tile + kit.number("{space.200}") : 0
  const narrowed = (values: Readonly<Record<string, number>>): Kit => {
    const number: Kit["number"] = (reference) => values[reference] ?? kit.number(reference)
    return Object.assign(Object.create(kit) as Kit, { number })
  }
  const word = wordOf(input.parts, kit)
  const roomy = given - beside >= kit.number("{space.1600}") + kit.number("{space.1200}")
  return [
    kit,
    ...(roomy ? [narrowed({ "{sizing.rows.text.w}": Math.max(given - beside, word) })] : []),
    narrowed({ "{sizing.rows.tile}": 0, "{sizing.rows.text.w}": Math.max(given, word) }),
  ]
}

export const leveled = (kit: Kit, values: Readonly<Record<string, number>>): Kit =>
  Object.assign(Object.create(kit) as Kit, {
    number: (reference: `{${string}}`) => values[reference] ?? kit.number(reference),
  })

export function fitted(given: RowsInput, plain: Kit, laying: Laying): Rows {
  const limit = given.fill || 0
  const kit = limit === 0 ? leveled(plain, { "{sizing.rows.level}": 0 }) : plain
  const input = limit === 0 && given.fillHeight === undefined ? { ...given, fillHeight: 0 } : given
  let last: Rows | undefined
  let failure: unknown
  for (const each of tiers(input, kit, laying)) {
    try {
      const laid = filled(input, each, laying)
      if (limit > 0 && laid.width <= limit) {
        last = laid
        break
      }
      last = last === undefined || laid.width < last.width ? laid : last
    } catch (error) {
      failure = error
    }
  }
  if (last === undefined) {
    if (given.roomy === true && kit.number("{sizing.rows.level}") > 0)
      return fitted(given, leveled(plain, { "{sizing.rows.level}": 0 }), laying)
    if (failure instanceof NoGutter && given.above === true && !given.plainTab)
      return fitted({ ...given, plainTab: true }, plain, laying)
    throw failure
  }
  if (limit > 0 && last.width > limit && kit.number("{sizing.rows.level}") > 0)
    return fitted(given, leveled(plain, { "{sizing.rows.level}": 0 }), laying)
  const tall = input.fillHeight
  if (tall === undefined || last.height <= tall) return last
  const best = last
  const smaller = [
    ...(kit.number("{sizing.rows.level}") > 0 ? [leveled(kit, { "{sizing.rows.level}": 0 })] : []),
    leveled(kit, { "{sizing.rows.level}": 0, "{sizing.rows.short}": 1 }),
  ]
  let least = best
  for (const each of smaller)
    for (const tier of tiers(input, each, laying)) {
      const laid = attempt(() => filled(input, tier, laying))
      if (laid === undefined || laid.width > limit) continue
      if (laid.height <= tall) return laid
      if (laid.height < least.height) least = laid
      break
    }
  return least
}

function attempt(lay: () => Rows): Rows | undefined {
  try {
    return lay()
  } catch {
    return undefined
  }
}

function filled(input: RowsInput, kit: Kit, laying: Laying): Rows {
  const natural = laying.once(input, kit)
  const { fill, gap } = input
  if (fill === undefined || natural.width >= fill) return taller(input, natural, kit, laying)
  const grow = Math.min(spread.most, 1 + (fill - natural.width) / Math.max(1, natural.spread))
  const wider = (at: number) => Math.floor(at * grow)
  const stretched: RowsInput = {
    ...input,
    gap: {
      ...gap,
      column: wider(gap.column),
      ...(gap.externalColumn === undefined ? {} : { externalColumn: wider(gap.externalColumn) }),
      ...(gap.between === undefined ? {} : { between: wider(gap.between) }),
      ...(gap.labelRoom === undefined ? {} : { labelRoom: wider(gap.labelRoom) }),
    },
  }
  try {
    const wide = laying.once(stretched, kit)
    return wide.width <= fill ? taller(stretched, wide, kit, laying) : taller(input, natural, kit, laying)
  } catch {
    return taller(input, natural, kit, laying)
  }
}

function taller(input: RowsInput, laid: Rows, kit: Kit, { once }: Laying): Rows {
  const { fillHeight, gap } = input
  if (fillHeight === undefined || laid.height === fillHeight) return laid
  if (laid.height > fillHeight) {
    let best = laid
    const keeps = [
      kit.number("{sizing.rows.squeeze.1}"),
      kit.number("{sizing.rows.squeeze.2}"),
      kit.number("{sizing.rows.squeeze.3}"),
      kit.number("{sizing.rows.squeeze.4}"),
    ]
    for (const keep of fillHeight === 0 ? keeps.toReversed() : keeps) {
      const lower = (at: number) => Math.floor(at * keep)
      try {
        const short = once(
          {
            ...input,
            gap: {
              ...gap,
              row: lower(gap.row),
              people: lower(gap.people),
              ...(gap.spine === undefined ? {} : { spine: lower(gap.spine) }),
            },
          },
          kit,
        )
        if (short.height < best.height) best = short
        if (short.height <= fillHeight) return short
        if (fillHeight === 0) return best
      } catch {
        if (fillHeight !== 0) return best
      }
    }
    return best
  }
  if (laid.rise <= 0) return laid
  const grow = Math.min(spread.most, 1 + (fillHeight - laid.height) / laid.rise)
  const higher = (at: number) => Math.floor(at * grow)
  try {
    const tall = once(
      {
        ...input,
        gap: {
          ...gap,
          row: higher(gap.row),
          people: higher(gap.people),
          ...(gap.spine === undefined ? {} : { spine: higher(gap.spine) }),
        },
      },
      kit,
    )
    return tall.height <= fillHeight && tall.width <= laid.width ? tall : laid
  } catch {
    return laid
  }
}

const measured = new WeakMap<Kit, Map<string, ReturnType<Kit["labelSize"]>>>()

export function remembered(kit: Kit): Kit {
  const known = measured.get(kit) ?? new Map<string, ReturnType<Kit["labelSize"]>>()
  measured.set(kit, known)
  return Object.assign(Object.create(kit) as Kit, {
    labelSize: (text: string, style?: Parameters<Kit["labelSize"]>[1], width?: number) => {
      const key = `${style ?? ""}\u0000${String(width ?? "")}\u0000${text}`
      const seen = known.get(key)
      if (seen !== undefined) return seen
      const size = kit.labelSize(text, style, width)
      known.set(key, size)
      return size
    },
  })
}

export function rowsLayout(input: RowsInput, plain: Kit): Rows {
  const row = input.above === true
  const given = input.roomy === true ? remembered(plain) : leveled(remembered(plain), { "{sizing.rows.level}": 0 })
  const kit: Kit = row
    ? Object.assign(Object.create(given) as Kit, {
        number: (reference: `{${string}}`) =>
          given.number(
            reference === "{sizing.rows.text.w}"
              ? "{sizing.rows.row.text.w}"
              : reference === "{sizing.rows.short}"
                ? "{sizing.rows.row.short}"
                : reference,
          ),
      })
    : given
  try {
    return fitted(input, kit, { once: rowsOnce, word: longestWord })
  } catch (error) {
    if (!(error instanceof NoGutter)) throw error
    try {
      return input.refuse("links", gutterLead(error, input.links))
    } catch (refusal) {
      if (refusal instanceof Error) reorderable.set(refusal, "gutter")
      throw refusal
    }
  }
}
