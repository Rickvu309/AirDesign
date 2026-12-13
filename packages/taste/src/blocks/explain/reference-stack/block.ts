import {
  BlockPropertyError,
  choice,
  counts,
  items,
  keysOf,
  text,
  type Item,
  type Property,
  quote,
} from "../../../tree/index.js"
import { drawBlock, noPadding, type LayoutFrame, type Place } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { chartHeader, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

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
      if (seen.has(said)) refuse(field, `two ${kind}s are named ${quote(name.trim())}; name each once`)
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

type Room = {
  readonly name: number
  readonly big: boolean
  readonly chip: number
  readonly rail: number
  readonly gap: number
  readonly inset: number
  readonly chipGap: number
  readonly iconInset: number
}

const widestWord = (names: readonly string[], kit: Kit, style: "body" | "body2" | "caption" = "body") =>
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
  const names = list.map(({ name }) => name)
  const bigWord = widestWord(names, kit)
  const bigNames = bigWord <= own.name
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
    name: Math.max(own.name, bigNames ? bigWord : widestWord(names, kit, "body2")),
    big: bigNames,
    chip:
      chipMark === 0
        ? own.chip
        : Math.max(
            kit.number("{sizing.referenceStack.iconChip}"),
            widestWord(chipWords, kit, "caption") + 2 * chipInset + chipMark,
          ),
    rail: Math.max(
      own.rail,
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

type StackRoom = { readonly w: number; readonly h: number }

const at = (x: number, y: number, w: number, h: number): Place => ({
  box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
  sizing: { w: "fixed", h: "fixed" },
})

function paint(color: "accent1" | "text2" | "background" | "background2") {
  return [{ kind: "solid" as const, color: { var: color } }]
}

function stack(
  input: Input,
  kit: Kit,
  form: "slide" | "poster",
  { w, h }: StackRoom,
  focus: readonly string[] | null,
): LayoutFrame {
  const { bands: list, rails } = input
  checked(input, limitsOf(form, rails.length), form)
  const room = roomOf(kit, form, input)
  const size = (name: string) => kit.number(`{sizing.referenceStack.${name}}`)
  const bandKeys = keysOf(list.map(({ name }) => name))
  const chipKeys = keysOf(list.flatMap(({ chips }) => chips.map(nameOf)))
  const railKeys = keysOf(rails.map(({ name }) => name))
  const icons = iconsOn(kit)
  const lit = new Set(
    focus === null
      ? rails.map(({ name }) => name.trim())
      : focus.map((name) =>
          rails.some((rail) => rail.name.trim() === name.trim())
            ? name.trim()
            : refuse("focus", `no rail is named ${name.trim()}: name one from rails`),
        ),
  )
  const railW = room.rail + room.gap
  const railsX = w - rails.length * railW
  const headingH = Math.max(
    ...rails.map(({ name }) => Math.ceil(kit.labelSize(`**${name.trim()}**`, "body", room.rail).h)),
  )
  const top = headingH + size("railGap")
  const gutter = size("gutter")
  const pitch = (h - top + gutter) / list.length
  const bandH = pitch - gutter
  const inset = room.inset
  const nameW = room.name
  const count = across(list)
  const chipsX = inset + nameW + room.gap
  const chipsEnd = railsX - room.gap
  const chipW = Math.min(
    size(form === "slide" ? "chip.most" : "poster.chip.most"),
    (chipsEnd - chipsX - (count - 1) * room.chipGap) / count,
  )
  const iconSide = size("chip.icon")
  const chipWords = list.flatMap(({ chips }) => chips.map((chip) => nameOf(chip).trim()))
  const fitOf = (iconRoom: number) => {
    const roomy = chipWords.every(
      (words) =>
        Math.max(...words.split(/\s+/u).map((word) => kit.labelSize(word, "body2").w)) <= chipW - 2 * inset - iconRoom,
    )
    const tallestIn = (style: "body2" | "caption") =>
      Math.max(...chipWords.map((words) => Math.ceil(kit.labelSize(words, style, chipW - 2 * inset - iconRoom).h)))
    const style =
      roomy && tallestIn("body2") + 4 * size("chip.inset") <= bandH ? ("body2" as const) : ("caption" as const)
    return { iconRoom, style, tallest: tallestIn(style) }
  }
  const marked = icons && list.some(({ chips }) => chips.some((chip) => iconOf(chip) !== ""))
  const withIcons = fitOf(marked ? iconSide + kit.number("{space.100}") : 0)
  const fitted = withIcons.style === "body2" || !marked ? withIcons : fitOf(0)
  const { iconRoom, style: chipStyle, tallest } = fitted
  const chipH = Math.min(Math.max(size("chip.h"), tallest + 2 * size("chip.inset")), bandH - 2 * size("chip.inset"))
  const railFits = (style: "body" | "body2" | "caption") =>
    rails.every(({ name }) =>
      name
        .trim()
        .split(/\s+/u)
        .every((word) => kit.labelSize(`**${word}**`, style).w <= room.rail - room.inset),
    )
  const railStyle = railFits("body") ? "heading-compact" : railFits("body2") ? "subheading" : "small"
  const weight = kit.number("{stroke.regular}")
  const square = size("square")
  const cap = size("cap")
  const railColor = (name: string) => (lit.has(name.trim()) ? "accent1" : "text2")
  let chipAt = 0
  const bandFrames = list.map(({ name, chips }, row) => {
    const key = bandKeys[row]!
    const keys = chipKeys.slice(chipAt, (chipAt += chips.length))
    const last = row === list.length - 1
    const segmentH = last ? bandH : bandH + gutter
    const nameH = Math.ceil(kit.labelSize(`**${name.trim()}**`, room.big ? "body" : "body2", nameW).h)
    return drawBlock({
      type: "frame",
      name: `Band: ${key}`,
      props: { ...at(0, top + row * pitch, w, bandH), layout: { mode: "none" }, fills: paint("background2") },
      children: [
        kit.part(
          "label",
          { name: `Band name: ${key}`, text: name.trim(), size: room.big ? "heading-compact" : "subheading" },
          { ...at(inset, (bandH - nameH) / 2, nameW, nameH), sizing: { w: "fixed", h: "hug" } },
        ),
        ...chips.map((chip, each) => {
          const icon = iconRoom > 0 ? iconOf(chip) : ""
          const words = nameOf(chip).trim()
          const wordsH = Math.ceil(kit.labelSize(words, chipStyle, chipW - 2 * inset - iconRoom).h)
          return drawBlock({
            type: "frame",
            name: `Chip: ${keys[each]!}`,
            props: {
              ...at(chipsX + each * (chipW + room.chipGap), (bandH - chipH) / 2, chipW, chipH),
              layout: {
                mode: "row",
                gap: kit.number("{space.100}"),
                padding: { t: 0, r: inset, b: 0, l: inset },
                align: "center-center",
              },
              fills: paint("background"),
            },
            children: [
              ...(icon === ""
                ? []
                : [
                    drawBlock({
                      type: "shape",
                      name: `Chip icon: ${keys[each]!}`,
                      props: {
                        ...at(0, 0, iconSide, iconSide),
                        geometry: { kind: "icon", name: icon.includes("/") ? icon : `lucide/${icon}` },
                      },
                    }),
                  ]),
              kit.part(
                "label",
                {
                  name: `Chip name: ${keys[each]!}`,
                  text: words,
                  size: chipStyle === "body2" ? "secondary" : "caption",
                  align: "center",
                },
                {
                  sizing: { w: "fill", h: "hug" },
                  box: { x: 0, y: 0, w: 0, h: wordsH, rotation: 0, flipH: false, flipV: false },
                },
              ),
            ],
          })
        }),
        ...rails.flatMap(({ name: railName }, index) => {
          const x = railsX + index * railW + railW / 2
          const color = railColor(railName)
          const railKey = railKeys[index]!
          return [
            drawBlock({
              type: "shape",
              name: `Rail: ${railKey} at ${key}`,
              props: { ...at(x - weight / 2, 0, weight, segmentH), geometry: { kind: "rect" }, fills: paint(color) },
            }),
            drawBlock({
              type: "shape",
              name: `Rail mark: ${railKey} at ${key}`,
              props: {
                ...at(x - square / 2, (bandH - square) / 2, square, square),
                geometry: { kind: "rect" },
                fills: paint(color),
              },
            }),
            ...(row === 0 || last
              ? [
                  drawBlock({
                    type: "shape",
                    name: `Rail cap: ${railKey} ${row === 0 ? "top" : "bottom"}`,
                    props: {
                      ...at(x - cap / 2, row === 0 ? 0 : bandH - weight, cap, weight),
                      geometry: { kind: "rect" },
                      fills: paint(color),
                    },
                  }),
                ]
              : []),
          ]
        }),
      ],
    })
  })
  const headings = rails.map(({ name }, index) =>
    kit.part(
      "label",
      { name: `Rail name: ${railKeys[index]!}`, text: name.trim(), size: railStyle, align: "center" },
      {
        ...at(railsX + index * railW + (railW - room.rail) / 2, 0, room.rail, headingH),
        sizing: { w: "fixed", h: "hug" },
      },
    ),
  )
  return {
    type: "frame",
    name: "Stack",
    props: { ...at(0, 0, w, h), layout: { mode: "none" } },
    children: [...headings, ...bandFrames],
  }
}

const focusProp: Property<readonly string[] | null> = {
  type: "null to light every rail, [] for none, or the names of the rails to light",
  default: null,
  accepts: (value): value is readonly string[] | null =>
    value === null || (Array.isArray(value) && value.every((name) => typeof name === "string" && name.trim() !== "")),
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
  fitWidth: true,
  fitHeight: true,
  minimum: (input, _form, kit) =>
    formOf(input) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : (() => {
          const room = roomOf(kit, "slide", input)
          const rails = input.rails.length
          return { w: narrowest(input.bands, rails, room) }
        })(),
  props: {
    size: choice(sizes, "auto"),
    title: text("Security, governance and operations span every level of the data platform", titleMeaning),
    bands,
    rails: items(["name"], concerns, { min: least.rails, max: poster.rails, deferMax: true }, ["icon"]),
    focus: focusProp,
  },
  variants: [],
  advice: "Shorten the chip names, or move finer capabilities to a slide for that band.",
  build: (input, kit, _form, roomW, roomH): LayoutFrame => {
    const header = chartHeader({ title: input.title.trim(), subtitle: "" }, kit)
    const headed = (w: number) =>
      (input.title.trim() === "" ? 0 : Math.ceil(kit.labelSize(`**${input.title.trim()}**`, "body", w).h)) +
      kit.number("{gap.group}")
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
        children: [header, stack(input, kit, "poster", { w, h: h - headed(w) }, input.focus)],
      }
    }
    if (!fits(input, limitsOf("slide", input.rails.length)))
      checked(input, limitsOf("slide", input.rails.length), "slide")
    const w = Math.max(
      roomW ?? kit.number("{layout.region.body.w}"),
      narrowest(input.bands, input.rails.length, roomOf(kit, "slide", input)),
    )
    const h = roomH ?? kit.number("{layout.region.body.h}")
    return {
      type: "frame",
      name: "Reference stack",
      props: {
        box: { ...origin, w, h },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "column", gap: "{gap.group}", padding: noPadding, align: "top-center" },
      },
      children: [header, stack(input, kit, "slide", { w, h: h - headed(w) }, input.focus)],
    }
  },
})
