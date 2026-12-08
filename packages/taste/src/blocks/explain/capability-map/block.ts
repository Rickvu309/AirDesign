import { BlockPropertyError, choice, counts, keysOf, text, type Property } from "../../../block-props.js"
import type { Child, LayoutFrame } from "../../../block-tree.js"
import {
  bankDomains,
  bankStatus,
  bankSubtitle,
  bankTitle,
  type Capability,
  type Domain,
  type Status,
  type Tone,
} from "./sample.js"
import type { Kit } from "../../../parts/define-part.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"

const slide = counts({ domains: 4, capabilities: 8, subcapabilities: 16, rows: 6 })
const poster = counts({ domains: 4, capabilities: 12, subcapabilities: 24, rows: 9 })
const labels = counts({ categories: 4, lines: 2 })
const sizes = ["auto", "slide", "poster"] as const
const tones: readonly Tone[] = ["positive", "caution", "negative", "neutral"]
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const origin = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `capability-map: ${note}`)
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isName = (value: unknown): value is string => typeof value === "string"

const isCapability = (value: unknown): value is Capability =>
  isRecord(value) &&
  isName(value.name) &&
  Array.isArray(value.subcapabilities) &&
  value.subcapabilities.every(isName) &&
  (value.status === undefined || isName(value.status)) &&
  Object.keys(value).every((field) => ["name", "subcapabilities", "status"].includes(field))

const isDomain = (value: unknown): value is Domain =>
  isRecord(value) &&
  isName(value.name) &&
  Array.isArray(value.capabilities) &&
  value.capabilities.every(isCapability) &&
  Object.keys(value).every((field) => ["name", "capabilities"].includes(field))

const domains: Property<readonly Domain[]> = {
  type: "ordered domains, each { name, capabilities: [{ name, subcapabilities: [name, ...], status? }] }",
  default: bankDomains,
  accepts: (value): value is readonly Domain[] => Array.isArray(value) && value.every(isDomain),
}

const status: Property<Status | null> = {
  type: "null, or one status dimension { dimension, categories: [{ name, tone: positive, caution, negative or neutral }] }",
  default: bankStatus,
  accepts: (value): value is Status | null =>
    value === null ||
    (isRecord(value) &&
      isName(value.dimension) &&
      Array.isArray(value.categories) &&
      value.categories.length <= labels.categories &&
      value.categories.every(
        (category: unknown) =>
          isRecord(category) &&
          isName(category.name) &&
          tones.some((tone) => tone === category.tone) &&
          Object.keys(category).length === 2,
      ) &&
      Object.keys(value).every((field) => ["dimension", "categories"].includes(field))),
}

const scoreGrid = "a rectangular two-axis score grid: use heat-map"
const maturity = "maturity steps: use maturity-assessment"
const systems = "systems rather than abilities: use system-landscape"

function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (["rows", "columns", "scores", "values", "axes"].some((field) => Object.hasOwn(raw, field)))
    refuse("domains", scoreGrid)
  if (["levels", "maturity", "steps", "stages"].some((field) => Object.hasOwn(raw, field))) refuse("domains", maturity)
  if (isRecord(raw.status) && typeof raw.status.dimension === "string" && /maturity/iu.test(raw.status.dimension))
    refuse("status", maturity)
  if (["systems", "elements", "parts", "links", "zones"].some((field) => Object.hasOwn(raw, field)))
    refuse("domains", systems)
  if (Object.hasOwn(raw, "capabilities") || Object.hasOwn(raw, "subcapabilities"))
    refuse("domains", "a flat list has no domain level: group the capabilities into domains")
  if (!Array.isArray(raw.domains)) return
  for (const domain of raw.domains) {
    if (!isRecord(domain)) continue
    const capabilities = domain.capabilities
    if (!Array.isArray(capabilities) || capabilities.length === 0)
      refuse("domains", `domain ${String(domain.name)} has no capability level: give it at least one capability`)
    for (const capability of capabilities) {
      if (isName(capability))
        refuse("domains", `${capability} has no subcapability level: give each capability its subcapabilities`)
      if (!isRecord(capability)) continue
      if (!Array.isArray(capability.subcapabilities) || capability.subcapabilities.length === 0)
        refuse(
          "domains",
          `capability ${String(capability.name)} has no subcapability level: give it at least one subcapability`,
        )
    }
  }
}

type Input = { readonly size: (typeof sizes)[number]; readonly domains: readonly Domain[] }

const tally = (list: readonly Domain[]) => ({
  domains: list.length,
  capabilities: list.flatMap(({ capabilities }) => capabilities).length,
  subcapabilities: list.flatMap(({ capabilities }) => capabilities.flatMap(({ subcapabilities }) => subcapabilities))
    .length,
})

const rowsOf = (capabilities: readonly Capability[]) =>
  capabilities.reduce((rows, { subcapabilities }) => rows + 1 + subcapabilities.length, 0)

type Limits = {
  readonly domains: number
  readonly capabilities: number
  readonly subcapabilities: number
  readonly rows: number
}

function fits(list: readonly Domain[], limits: Limits) {
  const counted = tally(list)
  return (
    counted.domains <= limits.domains &&
    counted.capabilities <= limits.capabilities &&
    counted.subcapabilities <= limits.subcapabilities &&
    list.every(({ capabilities }) => rowsOf(capabilities) <= limits.rows)
  )
}

function formOf({ size, domains: list }: Input) {
  if (size === "poster") return "poster"
  return size === "auto" && !fits(list, slide) ? "poster" : undefined
}

type Checked = { readonly marks: ReadonlyMap<string, Tone> | undefined }

function checked(list: readonly Domain[], given: Status | null): Checked {
  if (list.length === 0) refuse("domains", "give at least one domain")
  const every = (names: readonly string[], level: string) => {
    if (names.some((name) => name.trim() === "")) refuse("domains", `name every ${level}`)
    const seen = new Set<string>()
    for (const name of names) {
      const said = name.trim().toLowerCase()
      if (seen.has(said)) refuse("domains", `give ${name} one parent: each ${level} appears once`)
      seen.add(said)
    }
  }
  every(
    list.map(({ name }) => name),
    "domain",
  )
  const capabilities = list.flatMap(({ capabilities }) => capabilities)
  every(
    capabilities.map(({ name }) => name),
    "capability",
  )
  every(
    capabilities.flatMap(({ subcapabilities }) => subcapabilities),
    "subcapability",
  )
  const marked = capabilities.filter(({ status }) => status !== undefined && status.trim() !== "")
  if (marked.length === 0) return { marks: undefined }
  if (given === null) refuse("status", "give status with its dimension and categories for the capability statuses")
  if (given.dimension.trim() === "") refuse("status", "name the one status dimension")
  const names = given.categories.map(({ name }) => name.trim())
  if (names.length < 2) refuse("status", "give two to four status categories")
  if (names.some((name) => name === "") || new Set(names).size !== names.length)
    refuse("status", "give each status category its own name")
  if (new Set(given.categories.map(({ tone }) => tone)).size !== names.length)
    refuse("status", "give each status category its own tone")
  const tone = new Map(given.categories.map(({ name, tone }) => [name.trim(), tone]))
  for (const capability of capabilities) {
    const said = capability.status?.trim() ?? ""
    if (said === "")
      refuse("domains", `give ${capability.name} a status. Use a named "Unassessed" category for one not yet assessed`)
    if (!tone.has(said)) refuse("domains", `${capability.name} has status ${said}: name it in status.categories`)
  }
  const used = new Set(capabilities.map(({ status }) => status!.trim()))
  return { marks: new Map([...tone].filter(([name]) => used.has(name))) }
}

function tileHeight(list: readonly Domain[], width: number, kit: Kit) {
  const inset = kit.number("{part.node.inset.compact}")
  const line = kit.labelSize("Ag", "caption").h
  const room = width - 2 * inset
  const tallest = Math.max(
    ...list.flatMap(({ capabilities }) =>
      capabilities.flatMap(({ subcapabilities }) =>
        subcapabilities.map((name) => {
          const { h } = kit.labelSize(name.trim(), "caption", room)
          if (Math.round(h / line) > labels.lines)
            refuse("domains", `shorten ${name.trim()} to a business name that fits two lines`)
          return h
        }),
      ),
    ),
  )
  return Math.ceil(tallest + 2 * inset)
}

function capabilityOf(
  capability: Capability,
  key: string,
  tileKeys: readonly string[],
  tone: Tone | undefined,
  height: number,
  kit: Kit,
): Child {
  const heading: LayoutFrame = {
    type: "frame",
    name: `Capability heading: ${key}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{space.100}", padding: flat, align: "center-left" },
    },
    children: [
      ...(tone === undefined ? [] : [kit.part("status-mark", { name: `Status: ${key}`, state: tone, size: "small" })]),
      kit.part(
        "label",
        { name: `Capability: ${key}`, text: capability.name.trim(), size: "small", weight: "bold" },
        { sizing: { w: "fill", h: "hug" } },
      ),
    ],
  }
  return kit.part(
    "panel",
    { name: `Capability group: ${key}`, title: "", density: "compact" },
    {
      sizing: { w: "fill", h: "hug" },
      children: [
        heading,
        ...capability.subcapabilities.map((name, at) =>
          kit.part(
            "node",
            {
              name: `Subcapability: ${tileKeys[at]!}`,
              text: name.trim(),
              tone: "plain",
              size: "detail",
              inset: "compact",
              weight: "regular",
            },
            { sizing: { w: "fill", h: "hug", minH: height } },
          ),
        ),
      ],
    },
  )
}

function keyOf(given: Status, marks: ReadonlyMap<string, Tone>, kit: Kit): Child {
  return kit.part(
    "legend",
    {
      name: "Key",
      heading: given.dimension.trim(),
      entries: [...marks].map(([name, state]) => ({
        part: "status-mark",
        props: { state, size: "small" },
        words: name,
      })),
    },
    { sizing: { w: "hug", h: "hug" } },
  )
}

function narrowest(list: readonly Domain[], kit: Kit) {
  const count = Math.max(list.length, 1)
  const span =
    count * kit.number("{sizing.capabilityMap.domain}") + (count - 1) * kit.number("{sizing.capabilityMap.gutter}")
  return Math.max(kit.number("{sizing.capabilityMap.minimum.w}"), span)
}

function drawing(list: readonly Domain[], given: Status | null, width: number, kit: Kit): readonly Child[] {
  const { marks } = checked(list, given)
  const gutter = kit.number("{sizing.capabilityMap.gutter}")
  const domainWidth = (width - (list.length - 1) * gutter) / list.length
  const tileWidth =
    domainWidth - 2 * kit.number("{part.titled-box.compact.inset}") - 2 * kit.number("{part.panel.inset.compact}")
  const height = tileHeight(list, tileWidth, kit)
  const domainKeys = keysOf(list.map(({ name }) => name))
  const capabilities = list.flatMap(({ capabilities }) => capabilities)
  const capabilityKeys = keysOf(capabilities.map(({ name }) => name))
  const tileKeys = keysOf(capabilities.flatMap(({ subcapabilities }) => subcapabilities))
  let capabilityAt = 0
  let tileAt = 0
  const columns = list.map((domain, at) =>
    kit.part(
      "titled-box",
      { name: `Domain: ${domainKeys[at]!}`, title: domain.name.trim(), spacing: "compact" },
      {
        sizing: { w: "fill", h: "fill" },
        children: domain.capabilities.map((capability) => {
          const key = capabilityKeys[capabilityAt++]!
          const keys = tileKeys.slice(tileAt, (tileAt += capability.subcapabilities.length))
          const tone = marks?.get(capability.status?.trim() ?? "")
          return capabilityOf(capability, key, keys, tone, height, kit)
        }),
      },
    ),
  )
  const map: LayoutFrame = {
    type: "frame",
    name: "Domains",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: gutter, padding: flat, align: "top-left" },
    },
    children: columns,
  }
  return [map, ...(marks === undefined || given === null ? [] : [keyOf(given, marks, kit)])]
}

const guidance = [
  "Use `heat-map` for scores on two axes, `maturity-assessment` for maturity steps and `system-landscape` for software systems.",
  `List up to ${String(slide.domains)} domains in reading order. Give each domain its capabilities and each capability its subcapabilities, as business abilities such as "Assess credit risk", never product names. A slide holds ${String(slide.capabilities)} capabilities and ${String(slide.subcapabilities)} subcapabilities; size auto moves a larger map to the poster, which holds ${String(poster.capabilities)} and ${String(poster.subcapabilities)} on a 16:9 slide. On a 4:3 slide keep names short or split the map by domain.`,
  'For a status overlay, set `status` to one dimension with two to four categories, each with its own tone, and give every capability a status. Name a category "Unassessed" for capabilities not yet assessed. Set `status: null` and leave statuses out for the hierarchy alone. Name the scope in the subtitle.',
].join("\n\n")

export const capabilityMap = defineBlock({
  name: "capability-map",
  evidence: ["Nested, stacked or ranked levels"],
  family: "architecture-diagrams",
  layout: "grid",
  purpose: "Map what an enterprise can do as domains, capabilities and subcapabilities.",
  guidance,
  checkLines: true,
  checkInput,
  formOf,
  minimum: ({ domains: list, size }, _form, kit) =>
    formOf({ size, domains: list }) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : { w: narrowest(list, kit) },
  props: {
    size: choice(sizes, "auto"),
    title: text(bankTitle, titleMeaning),
    subtitle: text(bankSubtitle, subtitleMeaning),
    domains,
    status,
  },
  variants: [],
  advice: "Split the map by domain over two slides.",
  build: (input, kit): LayoutFrame => {
    const { title, subtitle, domains: list, status: given } = input
    const header = chartHeader({ title: title.trim(), subtitle: subtitle.trim() }, kit)
    if (formOf(input) === "poster") {
      if (!fits(list, poster))
        refuse(
          "domains",
          `the poster fits up to ${String(poster.domains)} domains, ${String(poster.capabilities)} capabilities and ${String(poster.subcapabilities)} subcapabilities, with ${String(poster.rows)} capabilities and subcapabilities in one domain. To fit it, split it into two diagrams by domain`,
        )
      const w = kit.number("{sizing.zonePoster.w}")
      return {
        type: "frame",
        name: "Capability map poster",
        props: {
          box: { ...origin, w, h: "{sizing.zonePoster.h}" },
          sizing: { w: "fixed", h: "fixed", minW: w, minH: "{sizing.zonePoster.h}" },
          layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "center-center" },
        },
        children: [header, ...drawing(list, given, w, kit)],
      }
    }
    if (!fits(list, slide)) refuse("size", "use auto or poster for a larger map")
    return {
      type: "frame",
      name: "Capability map",
      props: {
        box: { ...origin, w: "{layout.region.body.w}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-center" },
      },
      children: [header, ...drawing(list, given, narrowest(list, kit), kit)],
    }
  },
})
