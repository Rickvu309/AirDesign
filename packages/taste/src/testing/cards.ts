import * as doom from "@airdesign/doom"
import { block } from "../catalog/index.js"
import { partsOf } from "./parts-of.js"
import { filesDir, fs, nodePath } from "../variables/index.js"
import { styles } from "../variables/index.js"
import { type Format, formats } from "../variables/index.js"
import { addressed } from "./sample-pictures.js"
import { type Companion, companionOf, defaultVariantOf, sampleOf, variantsOf } from "./samples.js"

export const bases = ["standard", "references", "measured, no published source", "convention"] as const
const readable = ["full", "summary"]
const exhibitKinds = [
  "architecture-diagram",
  "bpmn",
  "c4",
  "carbon",
  "gov-uk",
  "ibcs",
  "nature-research-figure",
  "ons",
  "statistical-chart",
  "technical-figure",
  "uk-government-chart",
  "uk-government-table",
  "urban-institute",
] as const
type ExhibitKind = (typeof exhibitKinds)[number]
type RuleScope = ExhibitKind | "categorical-key"

const isExhibitKind = (value: unknown): value is ExhibitKind => exhibitKinds.some((kind) => kind === value)

export type Source = { readonly id: string; readonly read: string }
export type Rule = {
  readonly id: string
  readonly rule: string
  readonly source: { readonly id: string; readonly section: string }
  readonly basis: (typeof bases)[number]
  readonly variants?: readonly string[]
  readonly when?: string
  readonly scope?: readonly [RuleScope, ...RuleScope[]]
  readonly exceptVariants?: Readonly<Record<string, string>>
}
export type Measure = {
  readonly id: string
  readonly how: string
  readonly applicability?: readonly string[]
  readonly min: number
  readonly max: number
  readonly unit: string
}
const itemOrders = ["ordered", "unordered", "keyed"] as const
export type ItemOrder = {
  readonly kind: (typeof itemOrders)[number]
  readonly reason: string
  readonly source: { readonly id: string; readonly section: string }
}
export type Card = {
  readonly itemOrder?: ItemOrder
  readonly labelContext?: { readonly text: string; readonly source: Rule["source"] }
  readonly name: string
  readonly kind: "block" | "part"
  readonly variants?: readonly string[]
  readonly references: readonly unknown[]
  readonly rules: readonly Rule[]
  readonly measures: readonly Measure[]
  readonly instead?: readonly string[]
  readonly exhibits?: readonly ExhibitKind[]
}
export type Check = Rule & { readonly card: string }
export type Sheet = {
  readonly block: string
  readonly format: string
  readonly variant?: string
  readonly defaultSample?: true
  readonly styles: readonly string[]
  readonly definition: string
  readonly checklist: string
  readonly rules: readonly Check[]
  readonly itemOrder?: Pick<ItemOrder, "kind" | "reason">
  readonly labelContext?: string
  readonly props: unknown
  readonly companion?: Companion
}

export class CardError extends Error {}

const registerFolder = "register"
const registerPath = "packages/taste/files/cards/register"
const cardsDir = () => nodePath().join(filesDir(), "cards")

const namedVariants = (value: unknown) =>
  Array.isArray(value) && value.every((variant) => typeof variant === "string" && variant.trim() !== "")

const between = (what: string, list: unknown, low: number, high: number) => {
  if (!Array.isArray(list) || list.length < low || list.length > high)
    throw new CardError(
      `${what}: give ${String(low)} to ${String(high)}, not ${String(Array.isArray(list) ? list.length : 0)}`,
    )
  return list as readonly unknown[]
}

export function parseCard(name: string, raw: unknown, register: ReadonlyMap<string, Source>): Card {
  const card = raw as Partial<Card>
  if (card.kind !== "block" && card.kind !== "part") throw new CardError(`${name}: kind must be block or part`)
  const named: unknown = card.variants
  if (named !== undefined && !(card.kind === "block" && namedVariants(named)))
    throw new CardError(`${name}: only block cards declare variants by name`)
  const exhibits: unknown = card.exhibits
  if (exhibits !== undefined && !(card.kind === "block" && Array.isArray(exhibits) && exhibits.every(isExhibitKind)))
    throw new CardError(`${name}: only blocks declare exhibits from ${exhibitKinds.join(", ")}`)
  const itemOrder: Partial<ItemOrder> | undefined = card.itemOrder
  if (
    itemOrder !== undefined &&
    !(
      itemOrders.includes(itemOrder.kind as ItemOrder["kind"]) &&
      typeof itemOrder.reason === "string" &&
      itemOrder.reason.trim() !== "" &&
      readable.includes(register.get(itemOrder.source?.id ?? "")?.read ?? "") &&
      typeof itemOrder.source?.section === "string" &&
      itemOrder.source.section.trim() !== ""
    )
  )
    throw new CardError(
      `${name} itemOrder: give a kind from ${itemOrders.join(", ")}, a reason and a read source with its section`,
    )
  const labelContext = card.labelContext
  if (
    labelContext !== undefined &&
    !(
      card.kind === "block" &&
      typeof labelContext?.text === "string" &&
      labelContext.text.trim() !== "" &&
      readable.includes(register.get(labelContext.source?.id ?? "")?.read ?? "") &&
      typeof labelContext.source?.section === "string" &&
      labelContext.source.section.trim() !== ""
    )
  )
    throw new CardError(`${name} labelContext: give block label text and a read source with its section`)
  between(`${name} references`, card.references, 3, 5)
  for (const rule of between(`${name} rules`, card.rules, 5, 10) as readonly Partial<Rule>[]) {
    const source = register.get(rule.source?.id ?? "")
    if (source === undefined) throw new CardError(`${name} ${String(rule.id)}: cite a source from ${registerPath}`)
    if (!readable.includes(source.read))
      throw new CardError(
        `${name} ${String(rule.id)}: ${source.id} was not read; cite a source read in full or in summary`,
      )
    if (!bases.includes(rule.basis as Rule["basis"]))
      throw new CardError(`${name} ${String(rule.id)}: basis must be one of ${bases.join(", ")}`)
    if (typeof rule.id !== "string" || typeof rule.rule !== "string")
      throw new CardError(`${name}: every rule needs an id and a question`)
    if (rule.when !== undefined && (typeof rule.when !== "string" || rule.when.trim() === ""))
      throw new CardError(`${name} ${rule.id}: when must name a visible condition`)
    const variants: unknown = rule.variants
    if (variants !== undefined && !namedVariants(variants))
      throw new CardError(`${name} ${rule.id}: variants must be a list of names`)
    const scope: unknown = rule.scope
    if (
      scope !== undefined &&
      !(
        card.kind === "part" &&
        Array.isArray(scope) &&
        scope.length > 0 &&
        scope.every((kind) => kind === "categorical-key" || isExhibitKind(kind))
      )
    )
      throw new CardError(
        `${name} ${rule.id}: scope on part rules needs at least one of categorical-key, ${exhibitKinds.join(", ")}`,
      )
    const exceptions: unknown = rule.exceptVariants
    if (
      exceptions !== undefined &&
      !(
        card.kind === "block" &&
        typeof exceptions === "object" &&
        exceptions !== null &&
        !Array.isArray(exceptions) &&
        Object.keys(exceptions).length > 0 &&
        Object.entries(exceptions).every(
          ([variant, reason]) => variant.trim() !== "" && typeof reason === "string" && reason.trim() !== "",
        )
      )
    )
      throw new CardError(`${name} ${rule.id}: exceptVariants must name each excluded block variant and give a reason`)
  }
  const instead: unknown = card.instead
  if (instead !== undefined && !(Array.isArray(instead) && instead.every((id) => typeof id === "string")))
    throw new CardError(`${name} instead: name the part rules this card answers instead, as a list of rule ids`)
  for (const measure of card.measures ?? []) {
    if (!(typeof measure.min === "number" && typeof measure.max === "number" && measure.min <= measure.max))
      throw new CardError(`${name} ${String(measure.id)}: min and max must be numbers with min at most max`)
    const applicability: unknown = measure.applicability
    if (
      applicability !== undefined &&
      !(
        Array.isArray(applicability) &&
        applicability.length > 0 &&
        applicability.every(
          (variant) => typeof variant === "string" && (variant === "default" || variantsOf(name).includes(variant)),
        )
      )
    )
      throw new CardError(`${name} ${measure.id}: measure applicability must name at least one renderable variant`)
  }
  return card as Card
}

export function cards(dir = cardsDir()): ReadonlyMap<string, Card> {
  const read = (file: string): unknown => JSON.parse(fs().readFileSync(nodePath().join(dir, file), "utf8"))
  const register = new Map<string, Source>()
  const sourceFiles = fs()
    .readdirSync(nodePath().join(dir, registerFolder))
    .filter((file) => file.endsWith(".json"))
    .sort()
  for (const file of sourceFiles) {
    const name = file.slice(0, -".json".length)
    const source = read(nodePath().join(registerFolder, file)) as Source
    if (register.has(source.id)) throw new CardError(`${file}: ${source.id} already has a source file`)
    if (source.id !== name) throw new CardError(`${file}: source id ${source.id} must match its file name ${name}`)
    register.set(source.id, source)
  }
  const found = new Map(
    fs()
      .readdirSync(dir)
      .filter((file) => file.endsWith(".json"))
      .sort()
      .map((file) => {
        const name = file.slice(0, -".json".length)
        return [name, parseCard(name, read(file), register)] as const
      }),
  )
  const owners = new Map<string, string>()
  for (const [name, card] of found)
    for (const { id } of card.rules) {
      const owner = owners.get(id)
      if (owner !== undefined) throw new CardError(`${name} ${id}: ${owner} already has a rule with this id`)
      owners.set(id, name)
    }
  return found
}

const layerNames = new Proxy({}, { get: (_, name) => name })

const canonical = (value: unknown): unknown =>
  typeof value === "function"
    ? canonical(value(layerNames))
    : Array.isArray(value)
      ? value.map(canonical)
      : typeof value === "object" && value !== null
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, canonical((value as Record<string, unknown>)[key])]),
          )
        : value

export function digest(value: unknown): string {
  const { createHash } = process.getBuiltinModule("node:crypto")
  return `sha256:${createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex")}`
}

export type DrawingCode = {
  readonly block: typeof block
  readonly sampleOf: typeof sampleOf
  readonly styles: readonly { readonly id: string; readonly theme: doom.Theme }[]
  readonly format: Format
  readonly doom: Pick<typeof doom, "doomFromTree" | "measureWith" | "resolveSlide" | "slideBackground">
}

const judged = new Set(
  (
    JSON.parse(fs().readFileSync(nodePath().join(filesDir(), "judged-styles.json"), "utf8")) as {
      readonly styles: readonly string[]
    }
  ).styles,
)

export const ownCode: DrawingCode = {
  block,
  sampleOf,
  styles: styles.filter(({ id }) => judged.has(id)),
  format: formats[0]!,
  doom,
}

const shown = ({ id: _id, children, ...layer }: doom.Resolved): unknown => ({ ...layer, children: children.map(shown) })

export function drawnSlide(
  code: DrawingCode["doom"],
  fold: doom.Doom,
  slide: doom.NodeId,
  measure = code.measureWith({}),
) {
  const background = code.slideBackground(fold, slide)
  const layers = code.resolveSlide(fold, slide, measure)
  return { fold, slide, layers, drawing: { background, layers: layers.map(shown) } }
}

export function onSlide(
  code: DrawingCode["doom"],
  theme: doom.Theme,
  size: Format["size"],
  children: readonly doom.TreeNode[],
  measure = code.measureWith({}),
) {
  const grown = code.doomFromTree({ theme, size, slides: [{ children }] })
  return drawnSlide(code, grown.doom, grown.slides[0]!, measure)
}

export function blockOnSlide(
  name: string,
  sample: ReturnType<typeof sampleOf>,
  { block, doom }: Pick<DrawingCode, "block" | "doom">,
  theme: doom.Theme,
  format: Format,
  measure = doom.measureWith({}),
) {
  const tree = block(name, sample, { theme, size: format.size })
  const props = tree.props as doom.Props
  const atOrigin = { ...tree, props: { ...props, box: { ...props.box, x: 0, y: 0 } } }
  return onSlide(doom, theme, format.size, [atOrigin], measure)
}

export function drawingsOf(name: string, code: DrawingCode = ownCode, variant?: string) {
  const measure = code.doom.measureWith({})
  const sample = code.sampleOf(name, variant)
  return code.styles.map(
    ({ id, theme }) => [id, blockOnSlide(name, sample, code, theme, code.format, measure).drawing] as const,
  )
}

export function checklistOf(
  name: string,
  all: ReadonlyMap<string, Card> = cards(),
  variant?: string,
): readonly Check[] {
  const block = all.get(name)
  if (block === undefined) throw new CardError(`${name} has no card in packages/taste/files/cards`)
  const base = variant === undefined || variant === defaultVariantOf(name)
  const instead = new Set(block.instead)
  const exhibits = new Set(block.exhibits)
  const sample = sampleOf(name, variant)
  const titleOverride = "title" in sample ? { title: sample.title } : undefined
  let categoricalLegend = false
  const parts = partsOf(name, base && !("source" in sample) ? titleOverride : sample, (part, props) => {
    if (
      part === "legend" &&
      !(typeof props === "object" && props !== null && "kind" in props && props.kind === "sequential")
    )
      categoricalLegend = true
  })
  const partRules = parts.flatMap((part) => {
    const card = all.get(part)
    return card?.kind === "part" ? card.rules.map((rule) => ({ card: part, ...rule })) : []
  })
  const rulesOf = (part: string) => {
    const card = all.get(part)
    return card?.kind === "part" ? card.rules.map(({ id }) => id) : []
  }
  const anywhere = () =>
    new Set([
      ...partRules.map(({ id }) => id),
      ...variantsOf(name).flatMap((each) => partsOf(name, sampleOf(name, each), () => {}).flatMap(rulesOf)),
    ])
  if (base && [...instead].some((id) => !partRules.some((rule) => rule.id === id)))
    for (const id of instead)
      if (!anywhere().has(id))
        throw new CardError(`${name} instead: ${id} is no rule on a part card this block draws with`)
  return [
    ...block.rules
      .filter(({ exceptVariants }) => variant === undefined || !Object.hasOwn(exceptVariants ?? {}, variant))
      .map((rule) => ({ card: name, ...rule })),
    ...partRules.filter(
      ({ card, id, scope }) =>
        !instead.has(id) &&
        (scope === undefined ||
          scope.some((kind) =>
            kind === "categorical-key" ? card === "legend" && categoricalLegend : exhibits.has(kind),
          )),
    ),
  ]
}

export const askedChecklist = (rules: readonly Check[]) =>
  digest(rules.map(({ when: _when, exceptVariants: _except, variants: _variants, scope: _scope, ...rule }) => rule))

export const acceptsFrozenChecklist = (frozen: Sheet, current: Sheet): boolean =>
  frozen.checklist === current.checklist ||
  (digest(frozen.rules) === frozen.checklist && askedChecklist(frozen.rules) === current.checklist)

export function sheetOf(
  name: string,
  all: ReadonlyMap<string, Card> = cards(),
  format = ownCode.format,
  variant = defaultVariantOf(name),
): Sheet {
  const rules = checklistOf(name, all, variant)
  const companion = companionOf(name)
  const card = all.get(name)
  const itemOrder = card?.itemOrder
  const labelContext = card?.labelContext?.text
  return {
    block: name,
    format: format.name,
    styles: ownCode.styles.map(({ id }) => id),
    ...(variant === undefined ? {} : { variant }),
    ...(variant !== undefined && variant === defaultVariantOf(name) ? { defaultSample: true } : {}),
    definition: digest(drawingsOf(name, { ...ownCode, format }, variant)),
    checklist: askedChecklist(rules),
    rules,
    ...(itemOrder === undefined ? {} : { itemOrder: { kind: itemOrder.kind, reason: itemOrder.reason } }),
    ...(labelContext === undefined ? {} : { labelContext }),
    props: addressed(sampleOf(name, variant)),
    ...(companion === undefined ? {} : { companion }),
  }
}

export const sheetVariantsOf = (name: string): readonly (string | undefined)[] => [
  ...new Set([defaultVariantOf(name), ...variantsOf(name)]),
]

export function sheetsOf(
  name: string,
  all: ReadonlyMap<string, Card> = cards(),
  format = ownCode.format,
): readonly Sheet[] {
  return sheetVariantsOf(name).map((variant) => sheetOf(name, all, format, variant))
}
