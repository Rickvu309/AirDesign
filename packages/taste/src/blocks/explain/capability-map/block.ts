import {
  pastMost,
  BlockPropertyError,
  choice,
  counts,
  drawBlock,
  keysOf,
  text,
  type Property,
  advise,
  quote,
} from "../../../tree/index.js"
import type { Child, LayoutFrame, TemplateNode } from "../../../tree/index.js"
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
import type { Kit } from "../../../parts/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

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

const splitFix = "Split the map by domain over two diagrams."
const wish = (field: string, note: string) => advise(field, "block-form", note)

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
      if (!Array.isArray(capability.subcapabilities))
        refuse(
          "domains",
          `capability ${String(capability.name)} has no subcapability level: give it its subcapabilities, or an empty list`,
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

function countsRead(list: readonly Domain[], most: Limits, reads: string, fix: string) {
  const counted = tally(list)
  const told = { reads, fix }
  pastMost("domains", counted.domains, most.domains, { things: "domains", ...told })
  pastMost("domains", counted.capabilities, most.capabilities, { things: "capabilities", ...told })
  pastMost("domains", counted.subcapabilities, most.subcapabilities, { things: "subcapabilities", ...told })
  pastMost("domains", Math.max(0, ...list.map(({ capabilities }) => rowsOf(capabilities))), most.rows, {
    things: "capabilities and subcapabilities in one domain",
    ...told,
  })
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
  const bare = capabilities.find(({ subcapabilities }) => subcapabilities.length === 0)
  if (bare !== undefined)
    wish(
      "domains",
      `${quote(bare.name)} has no subcapabilities. Name what it is made of so every capability reads alike.`,
    )
  const marked = capabilities.filter(({ status }) => status !== undefined && status.trim() !== "")
  if (marked.length === 0) return { marks: undefined }
  if (given === null) refuse("status", "give status with its dimension and categories for the capability statuses")
  if (given.dimension.trim() === "") refuse("status", "name the one status dimension")
  const names = given.categories.map(({ name }) => name.trim())
  if (names.length < 2)
    wish("status", "one status category marks no difference. Give two to four, or set status to null.")
  if (/maturity/iu.test(given.dimension))
    wish("status", "maturity steps read better in maturity-assessment. Use it, or name another status dimension.")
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
  const inset = kit.number("{space.250}")
  const line = kit.labelSize("Ag", "caption").h
  const room = width - 2 * inset
  const tallest = Math.max(
    ...list.flatMap(({ capabilities }) =>
      capabilities.flatMap(({ subcapabilities }) =>
        subcapabilities.map((name) => {
          const { h } = kit.labelSize(name.trim(), "caption", room)
          if (Math.round(h / line) > labels.lines)
            advise(
              "domains",
              "block-words",
              `${quote(name.trim())} runs to ${String(Math.round(h / line))} lines, and a subcapability reads best on ${String(labels.lines)} or fewer. Shorten it to a business name.`,
            )
          return h
        }),
      ),
    ),
  )
  const larger = list.every(({ capabilities }) =>
    capabilities.every(({ subcapabilities }) =>
      subcapabilities.every((name) => kit.labelSize(name.trim(), "body2").w <= room),
    ),
  )
  return larger
    ? { height: Math.ceil(kit.labelSize("Ag", "body2").h), size: "secondary" }
    : { height: Math.ceil(tallest), size: "caption" }
}

const padding = (each: `{${string}}`) => ({ t: each, r: each, b: each, l: each })

function capabilityOf(
  capability: Capability,
  key: string,
  tileKeys: readonly string[],
  status: { readonly name: string } | undefined,
  lit: boolean,
  { size, big }: { readonly height: number; readonly size: string; readonly big: boolean },
  kit: Kit,
): Child {
  const heading: LayoutFrame = {
    type: "frame",
    name: `Capability heading: ${key}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
    },
    children: [
      kit.part(
        "label",
        { name: `Capability: ${key}`, text: capability.name.trim(), size: big ? "heading-compact" : "subheading" },
        { sizing: { w: "fill", h: "hug" } },
      ),
      ...(status === undefined
        ? []
        : [
            kit.part(
              "label",
              {
                name: `Status: ${key}`,
                text: lit ? `**${status.name}**` : status.name,
                size: "caption",
                emphasis: lit ? "emphasised" : "muted",
              },
              { sizing: { w: "fill", h: "hug" } },
            ),
          ]),
    ],
  }
  const group: TemplateNode = {
    type: "frame",
    name: `Capability group: ${key}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "column",
        gap: "{space.050}",
        padding: padding("{space.250}"),
        align: "top-left",
      },
      radius: "{radius.card}",
      fills: [{ kind: "solid", color: { var: "background2" } }],
      ...(lit
        ? {
            strokes: [{ kind: "solid", color: { var: "accent1" } }],
            stroke: { weight: "{stroke.regular}", align: "inside", dash: "solid" },
          }
        : {}),
    },
    children: [
      heading as TemplateNode,
      drawBlock({
        type: "shape",
        name: `Capability rule: ${key}`,
        props: {
          box: { x: 0, y: 0, w: 0, h: "{sizing.capabilityMap.rule}", rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fill", h: "fixed" },
          geometry: { kind: "rect" },
          fills: [{ kind: "solid", color: { var: "text2" }, opacity: "{opacity.200}" }],
        },
      }) as TemplateNode,
      ...capability.subcapabilities.map(
        (name, at) =>
          kit.part(
            "label",
            { name: `Subcapability: ${tileKeys[at]!}`, text: name.trim(), size },
            { sizing: { w: "fill", h: "hug" } },
          ) as TemplateNode,
      ),
    ],
  }
  return drawBlock(group)
}

function narrowest(list: readonly Domain[], kit: Kit) {
  const count = Math.max(list.length, 1)
  const span =
    count * kit.number("{sizing.capabilityMap.domain}") + (count - 1) * kit.number("{sizing.capabilityMap.gutter}")
  return Math.max(kit.number("{sizing.capabilityMap.minimum.w}"), span)
}

function drawing(
  list: readonly Domain[],
  given: Status | null,
  focus: readonly string[] | null,
  width: number,
  kit: Kit,
): readonly Child[] {
  const { marks } = checked(list, given)
  const gutter = kit.number("{sizing.capabilityMap.gutter}")
  const domainWidth = (width - (list.length - 1) * gutter) / list.length
  const tileWidth = domainWidth
  const big = width >= kit.number("{sizing.capabilityMap.bigNames}")
  const height = { ...tileHeight(list, tileWidth, kit), big }
  const domainKeys = keysOf(list.map(({ name }) => name))
  const capabilities = list.flatMap(({ capabilities }) => capabilities)
  const capabilityKeys = keysOf(capabilities.map(({ name }) => name))
  const tileKeys = keysOf(capabilities.flatMap(({ subcapabilities }) => subcapabilities))
  const litNames = new Set(
    focus === null
      ? capabilities
          .filter(({ status }) => marks?.get(status?.trim() ?? "") === "positive")
          .map(({ name }) => name.trim())
      : focus.map((name) => {
          const found = capabilities.find((capability) => capability.name.trim() === name.trim())
          return found === undefined
            ? refuse("focus", `no capability is named ${name.trim()}: name one from domains`)
            : found.name.trim()
        }),
  )
  let capabilityAt = 0
  let tileAt = 0
  const columns = list.map((domain, at): LayoutFrame => ({
    type: "frame",
    name: `Domain: ${domainKeys[at]!}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: "{space.150}", padding: flat, align: "top-left" },
    },
    children: [
      kit.part(
        "label",
        {
          name: `Domain name: ${domainKeys[at]!}`,
          text: domain.name.trim(),
          size: big ? "heading" : "heading-compact",
        },
        { sizing: { w: "fill", h: "hug" } },
      ),
      ...domain.capabilities.map((capability) => {
        const key = capabilityKeys[capabilityAt++]!
        const keys = tileKeys.slice(tileAt, (tileAt += capability.subcapabilities.length))
        const name = capability.status?.trim() ?? ""
        const tone = marks?.get(name)
        return capabilityOf(
          capability,
          key,
          keys,
          tone === undefined ? undefined : { name },
          litNames.has(capability.name.trim()),
          height,
          kit,
        )
      }),
    ],
  }))
  const map: LayoutFrame = {
    type: "frame",
    name: "Domains",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: gutter, padding: flat, align: "top-left" },
    },
    children: columns,
  }
  return [map]
}

const focusProp: Property<readonly string[] | null> = {
  type: "null to outline the capabilities in the positive status, [] for none, or the names of the capabilities to outline",
  default: null,
  accepts: (value): value is readonly string[] | null =>
    value === null || (Array.isArray(value) && value.every((name) => typeof name === "string" && name.trim() !== "")),
}

const guidance = [
  "Use `heat-map` for scores on two axes, `maturity-assessment` for maturity steps and `system-landscape` for software systems.",
  `List up to ${String(slide.domains)} domains in reading order. Give each domain its capabilities and each capability its subcapabilities, as business abilities such as "Assess credit risk", never product names. A slide holds ${String(slide.capabilities)} capabilities and ${String(slide.subcapabilities)} subcapabilities; size auto moves a larger map to the poster, which holds ${String(poster.capabilities)} and ${String(poster.subcapabilities)} on a 16:9 slide. On a 4:3 slide keep names short or split the map by domain.`,
  'For a status overlay, set `status` to one dimension with two to four categories, each with its own tone, and give every capability a status. Name a category "Unassessed" for capabilities not yet assessed. Set `status: null` and leave statuses out for the hierarchy alone. Name the status dimension and the scope in the subtitle, such as "Investment priorities across four retail banking domains".',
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
    focus: focusProp,
  },
  variants: [],
  advice: "Split the map by domain over two slides.",
  build: (input, kit): LayoutFrame => {
    const { title, subtitle, domains: list, status: given, focus } = input
    const header = chartHeader({ title: title.trim(), subtitle: subtitle.trim() }, kit)
    if (formOf(input) === "poster") {
      countsRead(list, poster, "a poster", splitFix)
      const w = kit.number("{sizing.zonePoster.w}")
      return {
        type: "frame",
        name: "Capability map poster",
        props: {
          box: { ...origin, w, h: "{sizing.zonePoster.h}" },
          sizing: { w: "fixed", h: "fixed", minW: w, minH: "{sizing.zonePoster.h}" },
          layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "center-center" },
        },
        children: [header, ...drawing(list, given, focus, w, kit)],
      }
    }
    countsRead(list, slide, "a slide", "Use size auto or poster for a larger map.")
    return {
      type: "frame",
      name: "Capability map",
      props: {
        box: { ...origin, w: "{layout.region.body.w}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        header,
        ...drawing(list, given, focus, Math.max(narrowest(list, kit), kit.number("{layout.region.body.w}")), kit),
      ],
    }
  },
})
