import type { LayoutFrame } from "../../tree/index.js"
import { BuildBudgetError, counts } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { type Channel } from "./rows-lanes.js"
import { LabelGutter, NoGutter, refusedLabel } from "./rows-gutter.js"
import { rowsOnce } from "./rows-layout.js"
import { gutterLead, reorderable } from "./rows-order.js"
import { type ServiceWords, serviceFootprint, serviceSizes } from "../flows/index.js"
import { quote } from "../../tree/index.js"
import type { Zone, ZoneLink, ZonePart } from "../zones/index.js"

export type RowsLink = ZoneLink & { readonly emphasised?: boolean }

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
    readonly rowLeast?: number
    readonly peopleLeast?: number
    readonly people: number
    readonly side: number
    readonly label?: number
    readonly pad?: number
    readonly between?: number
    readonly labelRoom?: number
    readonly wideLabel?: number
    readonly spine?: number
    readonly most?: number
  }
  readonly tethers?: readonly (readonly [string, string])[]
  readonly sideTop?: boolean
  readonly above?: boolean
  readonly snake?: boolean
  readonly upright?: boolean
  readonly plainTab?: boolean
  readonly flushTab?: boolean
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

const besideTile = (kit: Kit) => {
  const { tile, gap } = serviceSizes(kit)
  return tile > 0 ? tile + gap : 0
}

export function cardHeight(part: ZonePart, width: number, kit: Kit, stacked = false) {
  const room = Math.max(1, (stacked ? width : width - besideTile(kit)) - kit.number("{space.050}"))
  return serviceFootprint(wordsOf(part, kit), kit, room, stacked).h
}

function longestWord(parts: readonly ZonePart[], kit: Kit) {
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
  const most = stacked ? Math.max(text, serviceSizes(kit, true).tile) : besideTile(kit) + text
  return Math.min(
    most,
    Math.max(...parts.map((part) => serviceFootprint(wordsOf(part, kit), kit, undefined, stacked).w)),
  )
}

type Laying = {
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
  readonly tabBusy: boolean
}

const spread = counts({ most: 3 })
const reach = counts({ most: 1.5 })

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
  const upright =
    (input.fill ?? 0) > 0 &&
    input.upright !== false &&
    tile > 0 &&
    Math.max(given, word) < kit.number("{sizing.rows.text.w}")
  return [
    kit,
    ...(upright ? [narrowed({ "{sizing.rows.text.w}": Math.max(given, word) })] : []),
    ...(roomy ? [narrowed({ "{sizing.rows.text.w}": Math.max(given - beside, word) })] : []),
    narrowed({ "{sizing.rows.tile}": 0, "{sizing.rows.text.w}": Math.max(given, word) }),
  ]
}

const leveled = (kit: Kit, values: Readonly<Record<string, number>>): Kit =>
  Object.assign(Object.create(kit) as Kit, {
    number: (reference: `{${string}}`) => values[reference] ?? kit.number(reference),
  })

const outsiders = ({ parts, zones }: RowsInput) =>
  new Set(
    parts.filter(({ layer }) => !zones.some(({ name }) => name.trim() === layer.trim())).map(({ name }) => name.trim()),
  )

function fitted(given: RowsInput, plain: Kit, laying: Laying): Rows {
  const limit = given.fill || 0
  const kit = limit === 0 ? leveled(plain, { "{sizing.rows.level}": 0 }) : plain
  const input = limit === 0 && given.fillHeight === undefined ? { ...given, fillHeight: 0 } : given
  let last: Rows | undefined
  let failure: unknown
  let settled = 0
  for (const [index, each] of tiers(input, kit, laying).entries()) {
    try {
      const laid = filled(input, each, laying)
      if (limit > 0 && laid.width <= limit) {
        last = laid
        settled = index
        break
      }
      if (last === undefined || laid.width < last.width) [last, settled] = [laid, index]
    } catch (error) {
      spent(error)
      failure = error
    }
  }
  if (last === undefined) {
    if (given.roomy === true && kit.number("{sizing.rows.level}") > 0)
      return fitted(given, leveled(plain, { "{sizing.rows.level}": 0 }), laying)
    if (
      (failure instanceof NoGutter || (failure instanceof LabelGutter && failure.searched)) &&
      given.above === true &&
      !given.plainTab &&
      [failure.from, failure.to].some((name) => outsiders(given).has(name.trim()))
    )
      return fitted({ ...given, plainTab: true }, plain, laying)
    throw failure
  }
  if (limit > 0 && last.width > limit && kit.number("{sizing.rows.level}") > 0)
    return fitted(given, leveled(plain, { "{sizing.rows.level}": 0 }), laying)
  const tall = input.fillHeight
  if (tall === undefined || last.height <= tall) return last
  const shorter = (laid: Rows) => {
    if (laid.height <= tall) return laid
    const bare = leveled(kit, { "{sizing.rows.tile}": 0, "{sizing.rows.level}": 0 })
    const flat = tiers(input, bare, laying)
      .map((tier) => attempt(() => filled(input, tier, laying)))
      .find((each) => each !== undefined && each.width <= limit)
    return flat !== undefined && flat.height < laid.height ? flat : laid
  }
  if (last.height > tall * reach.most) return shorter(last)
  const stackedTile = kit.number("{sizing.rows.stackedTile}")
  const tiles = [kit.number("{sizing.rows.compactTile}"), kit.number("{sizing.rows.smallTile}")].filter(
    (side) => side < stackedTile,
  )
  const sized = (side: number) => ({ "{sizing.rows.stackedTile}": side })
  const smallest = sized(tiles.at(-1) ?? stackedTile)
  const smaller = [
    ...tiles.map((side) => leveled(kit, sized(side))),
    ...(kit.number("{sizing.rows.level}") > 0 ? [leveled(kit, { ...smallest, "{sizing.rows.level}": 0 })] : []),
    leveled(kit, { ...smallest, "{sizing.rows.level}": 0, "{sizing.rows.short}": 1 }),
    leveled(kit, { ...sized(kit.number("{sizing.rows.tile}")), "{sizing.rows.level}": 0, "{sizing.rows.short}": 1 }),
  ]
  const laidAt = (each: Kit) => {
    for (const tier of tiers(input, each, laying)) {
      const laid = attempt(() => filled(input, tier, laying))
      if (laid !== undefined && laid.width <= limit) return laid
    }
    return undefined
  }
  const tried = new Map<number, Rows | undefined>()
  const at = (index: number) =>
    tried.has(index) ? tried.get(index) : tried.set(index, laidAt(smaller[index]!)).get(index)
  const fits = (index: number) => {
    const laid = at(index)
    return laid !== undefined && laid.height <= tall
  }
  let high = smaller.length - 1
  const quick = tiers(input, smaller[high]!, laying)[settled]
  const glance = quick === undefined ? undefined : attempt(() => filled(input, quick, laying))
  if (glance !== undefined && glance.width <= limit && glance.height > tall)
    return shorter(glance.height < last.height ? glance : last)
  if (!fits(high)) {
    const least = at(high)
    return shorter(least !== undefined && least.height < last.height ? least : last)
  }
  let low = 0
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (fits(middle)) high = middle
    else low = middle + 1
  }
  return at(high)!
}

function spent(error: unknown) {
  if (error instanceof BuildBudgetError) throw error
}

function attempt(lay: () => Rows): Rows | undefined {
  try {
    return lay()
  } catch (error) {
    spent(error)
    return undefined
  }
}

function filled(given: RowsInput, kit: Kit, laying: Laying): Rows {
  const plain = laying.once(given, kit)
  const flush = plain.tabBusy ? attempt(() => laying.once({ ...given, flushTab: true }, kit)) : undefined
  const input = flush === undefined ? given : { ...given, flushTab: true }
  const natural = flush ?? plain
  const { fill, gap } = input
  const over = input.fillHeight !== undefined && input.fillHeight > 0 && natural.height > input.fillHeight
  if (fill !== undefined && natural.width > fill && natural.spread > 0) {
    const keep = 1 - (natural.width - fill) / natural.spread
    if (keep >= kit.number("{sizing.rows.squeeze.2}")) {
      const closer = (at: number) => Math.floor(at * keep)
      const tightened = attempt(() =>
        laying.once(
          {
            ...input,
            gap: {
              ...gap,
              column: closer(gap.column),
              labelRoom: gap.labelRoom ?? gap.column,
              ...(gap.externalColumn === undefined ? {} : { externalColumn: closer(gap.externalColumn) }),
              ...(gap.between === undefined ? {} : { between: closer(gap.between) }),
            },
          },
          kit,
        ),
      )
      if (tightened !== undefined && tightened.width <= fill) return taller(input, tightened, kit, laying)
    }
  }
  if (fill === undefined || natural.width >= fill || over) return taller(input, natural, kit, laying)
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
  } catch (error) {
    spent(error)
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
    const squeezed = (keep: number) =>
      attempt(() =>
        once(
          {
            ...input,
            gap: {
              ...gap,
              row: Math.max(Math.min(gap.row, gap.rowLeast ?? 0), Math.floor(gap.row * keep)),
              people: Math.max(Math.min(gap.people, gap.peopleLeast ?? 0), Math.floor(gap.people * keep)),
              ...(gap.spine === undefined ? {} : { spine: Math.floor(gap.spine * keep) }),
            },
          },
          kit,
        ),
      )
    if (fillHeight === 0) {
      for (const keep of keeps.toReversed()) {
        const short = squeezed(keep)
        if (short !== undefined) return short.height < laid.height ? short : laid
      }
      return laid
    }
    const tightest = squeezed(keeps.at(-1)!)
    if (tightest !== undefined && tightest.height > fillHeight) return tightest.height < laid.height ? tightest : laid
    for (const keep of keeps) {
      const short = keep === keeps.at(-1) ? tightest : squeezed(keep)
      if (short === undefined) return best
      if (short.height < best.height) best = short
      if (short.height <= fillHeight) return short
    }
    return best
  }
  if (laid.rise <= 0) return laid
  const grow = Math.min(spread.most, 1 + (fillHeight - laid.height) / laid.rise)
  const most = gap.most ?? kit.number("{sizing.rows.gapMost}")
  const higher = (at: number) => Math.max(at, Math.min(most, Math.floor(at * grow)))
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
  } catch (error) {
    spent(error)
    return laid
  }
}

const kitKeys = [
  "{sizing.rows.tile}",
  "{sizing.rows.stackedTile}",
  "{sizing.rows.text.w}",
  "{sizing.rows.level}",
  "{sizing.rows.short}",
] as const

function cached(): Laying["once"] {
  const seen = new Map<string, { readonly laid: Rows } | { readonly failed: unknown }>()
  return (input, kit) => {
    const key = JSON.stringify([
      input.gap,
      input.limits,
      input.plainTab === true,
      input.flushTab === true,
      kitKeys.map((reference) => kit.number(reference)),
    ])
    const known = seen.get(key)
    if (known !== undefined) {
      if ("laid" in known) return known.laid
      throw known.failed
    }
    try {
      const laid = rowsOnce(input, kit)
      seen.set(key, { laid })
      return laid
    } catch (error) {
      spent(error)
      seen.set(key, { failed: error })
      throw error
    }
  }
}

const measured = new WeakMap<Kit["labelSize"], Map<string, ReturnType<Kit["labelSize"]>>>()

function remembered(kit: Kit): Kit {
  const known = measured.get(kit.labelSize) ?? new Map<string, ReturnType<Kit["labelSize"]>>()
  measured.set(kit.labelSize, known)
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

export function rowsLayout(input: RowsInput, shown: Kit): Rows {
  const row = input.above === true
  const plain =
    input.fillHeight === undefined
      ? leveled(shown, { "{sizing.rows.stackedTile}": shown.number("{sizing.rows.tile}") })
      : shown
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
    return fitted(input, kit, { once: cached(), word: longestWord })
  } catch (caught) {
    let error = caught
    if (error instanceof LabelGutter)
      try {
        refusedLabel(error, input.refuse)
      } catch (refused) {
        error = refused
      }
    if (!(error instanceof NoGutter)) throw error
    try {
      return input.refuse("links", gutterLead(error, input.links))
    } catch (refusal) {
      if (refusal instanceof Error) reorderable.set(refusal, "gutter")
      throw refusal
    }
  }
}
