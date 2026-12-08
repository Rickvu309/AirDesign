import {
  BlockPropertyError,
  choice,
  counts,
  items,
  keysOf,
  text,
  type Item,
  type Property,
} from "../../../block-props.js"
import { columnFrame, gridFrame, noPadding, type Child, type LayoutFrame, type Place } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { besideHeight, iconBeside } from "../../../families/labels/card-labels.js"
import { chartHeader, titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"

const slide = counts({ bands: 5, rails: 3, chips: 15, across: 3 })
const poster = counts({ bands: 8, rails: 4, chips: 24, across: 3, acrossBesideFour: 2 })
const least = counts({ bands: 2, rails: 2 })
const sizes = ["auto", "slide", "poster"] as const
const origin = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
const closeBlock = "use layers for bands, chips or a single bracket"

type Chip = string | { readonly name: string; readonly icon?: string }
type Band = { readonly name: string; readonly chips: readonly Chip[] }
type Rail = Item<"name", "icon">
type Input = { readonly size: (typeof sizes)[number]; readonly bands: readonly Band[]; readonly rails: readonly Rail[] }

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `reference-stack: ${note}`)
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const iconName = /^([a-z0-9-]+\/)?[a-z0-9-]{1,60}$/u
const nameOf = (chip: Chip) => (typeof chip === "string" ? chip : chip.name)
const iconOf = (chip: Chip) => (typeof chip === "string" ? "" : (chip.icon?.trim() ?? ""))
const isIcon = (value: unknown) =>
  value === undefined || (typeof value === "string" && (value.trim() === "" || iconName.test(value.trim())))

const isChip = (value: unknown): value is Chip =>
  typeof value === "string" ||
  (isRecord(value) &&
    typeof value.name === "string" &&
    isIcon(value.icon) &&
    Object.keys(value).every((field) => field === "name" || field === "icon"))

const isBand = (value: unknown): value is Band =>
  isRecord(value) &&
  typeof value.name === "string" &&
  Array.isArray(value.chips) &&
  value.chips.every(isChip) &&
  Object.keys(value).every((field) => field === "name" || field === "chips")

const platform: readonly Band[] = [
  {
    name: "Consumption",
    chips: [
      { name: "Dashboards", icon: "tech/grafana" },
      { name: "Notebooks", icon: "azure/databricks" },
    ],
  },
  {
    name: "Analytics",
    chips: [
      { name: "Warehouse", icon: "aws/redshift" },
      { name: "Model store", icon: "aws/sagemaker" },
    ],
  },
  {
    name: "Processing",
    chips: [
      { name: "Batch jobs", icon: "k8s/job" },
      { name: "Stream jobs", icon: "gcp/dataflow" },
    ],
  },
  {
    name: "Storage",
    chips: [
      { name: "Data lake", icon: "aws/s3" },
      { name: "Metadata", icon: "aws/glue" },
    ],
  },
  {
    name: "Infrastructure",
    chips: [
      { name: "Clusters", icon: "k8s/kubernetes" },
      { name: "Networks", icon: "aws/vpc" },
    ],
  },
]

const concerns: readonly Rail[] = [
  { name: "Security", icon: "aws/security-hub" },
  { name: "Governance", icon: "aws/organizations" },
  { name: "Operations", icon: "aws/cloudwatch" },
]

const bands: Property<readonly Band[]> = {
  type: `${String(least.bands)} to ${String(poster.bands)} bands, user-facing level first and shared infrastructure last, each { name, chips: [capability or { name, icon }, ...] } with 1 to ${String(slide.across)} chips`,
  default: platform,
  accepts: (value): value is readonly Band[] => Array.isArray(value) && value.every(isBand),
}

function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (Object.hasOwn(raw, "groups") || Object.hasOwn(raw, "brackets"))
    refuse("rails", `a concern over some bands is a bracket: ${closeBlock}`)
  if (!Array.isArray(raw.rails)) return
  if (raw.rails.length < least.rails)
    refuse(
      "rails",
      `give at least ${String(least.rails)} concerns that span every band, each its own rail; with fewer, ${closeBlock}`,
    )
  for (const rail of raw.rails)
    if (isRecord(rail) && ["from", "to", "bands", "spans"].some((field) => Object.hasOwn(rail, field)))
      refuse(
        "rails",
        `${String(rail.name)} covers only some bands; every rail spans every band. For a concern over some bands, ${closeBlock}`,
      )
}

type Limits = { readonly bands: number; readonly rails: number; readonly chips: number; readonly across: number }

const limitsOf = (form: "slide" | "poster", rails: number): Limits =>
  form === "slide" ? slide : { ...poster, across: rails > slide.rails ? poster.acrossBesideFour : poster.across }

const fits = ({ bands: list, rails }: Input, limits: Limits) =>
  list.length <= limits.bands &&
  rails.length <= limits.rails &&
  list.flatMap(({ chips }) => chips).length <= limits.chips &&
  list.every(({ chips }) => chips.length <= limits.across)

function formOf(input: Input) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fits(input, limitsOf("slide", input.rails.length)) ? "poster" : undefined
}

function checked({ bands: list, rails }: Input, limits: Limits, form: "slide" | "poster") {
  const more = form === "slide" ? "use size auto or poster for a larger stack" : "split it into two stacks"
  if (list.length < least.bands) refuse("bands", `give at least ${String(least.bands)} bands`)
  if (list.length > limits.bands) refuse("bands", `the ${form} fits up to ${String(limits.bands)} bands; ${more}`)
  if (rails.length > limits.rails) refuse("rails", `the ${form} fits up to ${String(limits.rails)} rails; ${more}`)
  const chips = list.flatMap(({ chips }) => chips.map(nameOf))
  if (chips.length > limits.chips)
    refuse(
      "bands",
      `the ${form} fits up to ${String(limits.chips)} chips; move finer capabilities to a slide per band, or ${more}`,
    )
  const distinct = (names: readonly string[], field: string, kind: string) => {
    const seen = new Set<string>()
    for (const name of names) {
      const said = name.trim().toLowerCase()
      if (said === "") refuse(field, `name every ${kind}`)
      if (seen.has(said)) refuse(field, `two ${kind}s are named "${name.trim()}"; name each once`)
      seen.add(said)
    }
  }
  distinct(
    list.map(({ name }) => name),
    "bands",
    "band",
  )
  distinct(
    rails.map(({ name }) => name),
    "rails",
    "rail",
  )
  distinct(chips, "bands", "chip")
  for (const { name, chips: held } of list) {
    if (held.length === 0) refuse("bands", `give ${name.trim()} at least one capability chip`)
    if (held.length > limits.across)
      refuse(
        "bands",
        `${name.trim()} holds ${String(held.length)} chips and a band holds ${String(limits.across)} beside ${String(rails.length)} rails; move the finer capabilities to a slide for that band`,
      )
  }
}

const keyBand = "Band: one level, top to bottom"
const keyRail = "Rail: every level, left to right"

const keyReach = (kit: Kit, words: string) =>
  Math.ceil(
    kit.labelSize(words, "caption").w +
      kit.number("{sizing.referenceStack.key.rail}") +
      kit.number("{part.legend.near}") +
      kit.number("{sizing.referenceStack.wordSlack}"),
  )

type Room = {
  readonly name: number
  readonly chip: number
  readonly rail: number
  readonly gap: number
  readonly inset: number
  readonly chipGap: number
  readonly iconInset: number
}

const widestWord = (names: readonly string[], kit: Kit, style: "body2" | "caption" = "body2") =>
  Math.ceil(
    Math.max(
      0,
      ...names.flatMap((name) => name.trim().split(/\s+/u)).map((word) => kit.labelSize(`**${word}**`, style).w),
    ),
  )

const iconsOn = (kit: Kit) => kit.number("{sizing.rows.icons}") > 0 && kit.number("{sizing.referenceStack.icons}") > 0

function roomOf(kit: Kit, form: "slide" | "poster", { bands: list, rails }: Pick<Input, "bands" | "rails">): Room {
  const slideForm = form === "slide"
  const own = {
    name: kit.number(slideForm ? "{sizing.referenceStack.name}" : "{sizing.referenceStack.poster.name}"),
    chip: kit.number(slideForm ? "{sizing.referenceStack.chip}" : "{sizing.referenceStack.poster.chip}"),
    rail: kit.number(slideForm ? "{sizing.referenceStack.rail}" : "{sizing.referenceStack.poster.rail}"),
    gap: kit.number(slideForm ? "{sizing.referenceStack.gap}" : "{sizing.referenceStack.poster.gap}"),
  }
  const railInset = kit.number("{part.node.inset.compact}")
  const mark =
    kit.number("{part.node.icon}") +
    kit.number("{part.node.icon.gap}") +
    kit.number("{sizing.referenceStack.wordSlack}")
  const railMark = iconsOn(kit) && rails.some(({ icon = "" }) => icon.trim() !== "") ? mark : 0
  const chipInset = kit.number("{part.node.inset.compact}")
  const chipWords = list.flatMap(({ chips }) => chips.filter((chip) => iconOf(chip) !== "").map(nameOf))
  const chipMark = iconsOn(kit) && chipWords.length > 0 ? mark : 0
  return {
    name: Math.max(
      own.name,
      widestWord(
        list.map(({ name }) => name),
        kit,
      ),
    ),
    chip:
      chipMark === 0
        ? own.chip
        : Math.max(
            kit.number("{sizing.referenceStack.iconChip}"),
            widestWord(chipWords, kit, "caption") + 2 * chipInset + chipMark,
          ),
    rail: Math.max(
      own.rail,
      Math.ceil((keyReach(kit, keyRail) - (rails.length - 1) * own.gap) / rails.length),
      widestWord(
        rails.map(({ name }) => name),
        kit,
        "caption",
      ) +
        2 * railInset +
        railMark,
    ),
    gap: own.gap,
    inset: kit.number("{sizing.referenceStack.inset}"),
    chipGap: kit.number("{sizing.referenceStack.chipGap}"),
    iconInset: kit.number(slideForm ? "{sizing.referenceStack.iconInset}" : "{sizing.referenceStack.poster.iconInset}"),
  }
}

const across = (list: readonly Band[]) => Math.max(1, ...list.map(({ chips }) => chips.length))

function narrowest(list: readonly Band[], rails: number, room: Room) {
  const count = across(list)
  const stack = 2 * room.inset + room.name + room.gap + count * room.chip + (count - 1) * room.chipGap
  return stack + rails * (room.gap + room.rail)
}

function bandHeight(list: readonly Band[], room: Room, chipWidth: number, kit: Kit, icons: boolean) {
  const chipInset = kit.number(icons ? "{part.node.inset.compact}" : "{part.node.inset.detail}")
  const beside = { inset: chipInset, icon: kit.number("{part.node.icon}"), gap: kit.number("{part.node.icon.gap}") }
  const tallest = Math.max(
    ...list.flatMap(({ name, chips }) => [
      kit.labelSize(`**${name.trim()}**`, "body2", room.name).h,
      ...chips.map((chip) =>
        icons && iconOf(chip) !== ""
          ? besideHeight(`**${nameOf(chip).trim()}**`, chipWidth, beside, kit)
          : kit.labelSize(`**${nameOf(chip).trim()}**`, "caption", chipWidth - 2 * chipInset).h + 2 * chipInset,
      ),
    ]),
  )
  return Math.ceil(tallest + 2 * (icons ? room.iconInset : room.inset))
}

type Placed = { readonly key: string; readonly chipKeys: readonly string[]; readonly at: number }

function band(
  kit: Kit,
  { name, chips }: Band,
  { key, chipKeys, at }: Placed,
  count: number,
  room: Room,
  height: number,
  icons: boolean,
): Child {
  const edge = icons ? room.iconInset : room.inset
  const inset = { t: edge, r: room.inset, b: edge, l: room.inset }
  return kit.part(
    "card",
    { name: `Band: ${key}` },
    {
      sizing: { w: "fill", h: "fill", minH: height },
      cell: { row: at, col: 0 },
      layout: {
        mode: "grid",
        columns: [{ px: room.name }, { fr: 1 }],
        rows: [{ fr: 1 }],
        gap: room.gap,
        padding: inset,
      },
      children: [
        columnFrame(
          `Name: ${key}`,
          { sizing: { w: "fill", h: "fill" }, cell: { row: 0, col: 0 }, align: "center-left" },
          [kit.part("label", { name: `Band name: ${key}`, text: name.trim(), size: "subheading" })],
        ),
        columnFrame(
          `Held: ${key}`,
          { sizing: { w: "fill", h: "fill" }, cell: { row: 0, col: 1 }, align: "center-left" },
          [
            gridFrame(
              `Chips: ${key}`,
              {
                sizing: { w: "fill", h: "hug" },
                columns: Array.from({ length: count }, () => ({ fr: 1 })),
                rows: ["hug"],
                gap: room.chipGap,
              },
              chips.map((chip, each) => {
                const icon = icons ? iconOf(chip) : ""
                return iconBeside(
                  kit.part(
                    "node",
                    {
                      name: `Chip: ${chipKeys[each]!}`,
                      text: nameOf(chip).trim(),
                      icon,
                      ...(icons ? { inset: "compact" } : {}),
                      tone: "plain",
                      size: "detail",
                      align: icon === "" ? "center" : "left",
                    },
                    { sizing: { w: "fill", h: "fill" }, cell: { row: 0, col: each } },
                  ),
                )
              }),
            ),
          ],
        ),
      ],
    },
  )
}

function stack(input: Input, kit: Kit, form: "slide" | "poster"): LayoutFrame {
  const { bands: list, rails } = input
  checked(input, limitsOf(form, rails.length), form)
  const room = roomOf(kit, form, input)
  const count = across(list)
  const bandKeys = keysOf(list.map(({ name }) => name))
  const chipKeys = keysOf(list.flatMap(({ chips }) => chips.map(nameOf)))
  const icons = iconsOn(kit)
  const railKeys = keysOf(rails.map(({ name }) => name))
  const page = kit.number("{sizing.zonePoster.w}")
  const chipWidth =
    form === "slide" ? room.chip : Math.floor((page - narrowest(list, rails.length, { ...room, chip: 0 })) / count)
  const height = bandHeight(list, room, chipWidth, kit, icons)
  let chipAt = 0
  return gridFrame(
    "Stack",
    {
      sizing: { w: "fill", h: "fill" },
      columns: [{ fr: 1 }, ...rails.map(() => ({ px: room.rail }))],
      rows: list.map(() => ({ fr: 1 })),
      gap: room.gap,
    },
    [
      ...list.map((each, at) => {
        const keys = chipKeys.slice(chipAt, (chipAt += each.chips.length))
        return band(kit, each, { key: bandKeys[at]!, chipKeys: keys, at }, count, room, height, icons)
      }),
      ...rails.map(({ name, icon = "" }, at) => {
        const mark = iconsOn(kit) ? icon.trim() : ""
        return iconBeside(
          kit.part(
            "node",
            {
              name: `Rail: ${railKeys[at]!}`,
              text: name.trim(),
              icon: mark,
              tone: "light",
              emphasis: "emphasised",
              size: "detail",
              inset: "compact",
              align: mark === "" ? "center" : "left",
            },
            { sizing: { w: "fill", h: "fill" }, cell: { row: 0, col: at + 1, rowSpan: list.length } },
          ),
        )
      }),
    ],
  )
}

const tall = (w: `{${string}}`) => ({ box: { ...origin, w }, sizing: { w: "fixed", h: "fill" } }) as const

const keyEntry = (
  kit: Kit,
  name: string,
  mark: "part" | "highlighted-node",
  words: string,
  sample: Child,
  cell: Place,
) =>
  kit.part("legend", { name, entries: [{ part: "swatch", props: { mark }, words }] }, { ...cell, children: [sample] })

function key(kit: Kit, rails: number, room: Room): Child {
  const place = { sizing: { w: "hug", h: "fill" } } as const
  return gridFrame(
    "Key",
    {
      sizing: { w: "fill", h: "hug" },
      columns: [{ fr: 1 }, ...Array.from({ length: rails }, () => ({ px: room.rail }))],
      rows: ["hug"],
      gap: room.gap,
    },
    [
      keyEntry(
        kit,
        "Key: bands",
        "part",
        keyBand,
        kit.part("card", { name: "Key: band sample" }, { ...tall("{sizing.referenceStack.key.band}"), children: [] }),
        { ...place, cell: { row: 0, col: 0 } },
      ),
      keyEntry(
        kit,
        "Key: rails",
        "highlighted-node",
        keyRail,
        kit.part(
          "node",
          {
            name: "Key: rail sample",
            text: "",
            tone: "light",
            emphasis: "emphasised",
            size: "detail",
            inset: "compact",
          },
          tall("{sizing.referenceStack.key.rail}"),
        ),
        { ...place, cell: { row: 0, col: 1, colSpan: rails } },
      ),
    ],
  )
}

const guidance = [
  `List the bands from the user-facing level at the top to shared infrastructure at the bottom, each naming one level of the same kind, with its finer capabilities as chips written in one grammatical form. Give at least two rails: concerns such as security or operations that apply to every band. A concern over only some bands, or a single concern, belongs in layers as a bracket.`,
  `A slide holds ${String(slide.bands)} bands, ${String(slide.rails)} rails and ${String(slide.chips)} chips, ${String(slide.across)} to a band; size auto moves a larger stack to the poster on a 16:9 slide, which holds ${String(poster.bands)} bands, ${String(poster.rails)} rails and ${String(poster.chips)} chips (${String(poster.acrossBesideFour)} to a band beside ${String(poster.rails)} rails). Eight bands fit the poster when each chip name fits one line beside its icon, about ten letters. On a 4:3 slide keep chip names short. Write the finding, such as which concerns cover every level, in title.`,
].join("\n\n")

export const referenceStack = defineBlock({
  name: "reference-stack",
  evidence: ["Nested, stacked or ranked levels"],
  family: "architecture-diagrams",
  purpose: "Stack levels of capability with the concerns that cut across all of them.",
  guidance,
  layout: "grid",
  checkLines: true,
  checkInput,
  formOf,
  minimum: (input, _form, kit) =>
    formOf(input) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : (() => {
          const room = roomOf(kit, "slide", input)
          const rails = input.rails.length
          return {
            w: Math.max(narrowest(input.bands, rails, room), keyReach(kit, keyBand) + rails * (room.gap + room.rail)),
          }
        })(),
  props: {
    size: choice(sizes, "auto"),
    title: text("Security, governance and operations span every level of the data platform", titleMeaning),
    bands,
    rails: items(["name"], concerns, { min: least.rails, max: poster.rails, deferMax: true }, ["icon"]),
  },
  variants: [],
  advice: "Shorten the chip names, or move finer capabilities to a slide for that band.",
  build: (input, kit): LayoutFrame => {
    const header = chartHeader({ title: input.title.trim(), subtitle: "" }, kit)
    if (formOf(input) === "poster") {
      const w = kit.number("{sizing.zonePoster.w}")
      const h = kit.number("{sizing.zonePoster.h}")
      return {
        type: "frame",
        name: "Reference stack poster",
        props: {
          box: { ...origin, w, h },
          sizing: { w: "fixed", h: "fixed", minW: w, minH: h },
          layout: { mode: "column", gap: "{gap.group}", padding: noPadding, align: "top-center" },
        },
        children: [header, stack(input, kit, "poster"), key(kit, input.rails.length, roomOf(kit, "poster", input))],
      }
    }
    if (!fits(input, limitsOf("slide", input.rails.length)))
      checked(input, limitsOf("slide", input.rails.length), "slide")
    return {
      type: "frame",
      name: "Reference stack",
      props: {
        box: { ...origin, w: "{layout.region.body.w}", h: "{layout.region.body.h}" },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.group}", padding: noPadding, align: "top-center" },
      },
      children: [header, stack(input, kit, "slide"), key(kit, input.rails.length, roomOf(kit, "slide", input))],
    }
  },
})
