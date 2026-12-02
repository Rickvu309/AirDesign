import * as doom from "@airdesign/doom"
import { block, partsOf } from "../blocks/index.js"
import { filesDir, fs, nodePath } from "../package-files.js"
import { styles } from "../styles.js"
import { type Format, formats } from "../variables.js"
import { addressed } from "./sample-pictures.js"
import { type Companion, companionOf, sampleOf } from "./samples.js"

export const bases = ["standard", "references", "measured, no published source", "convention"] as const
const readable = ["full", "summary"]

export type Source = { readonly id: string; readonly read: string }
export type Rule = {
  readonly id: string
  readonly rule: string
  readonly source: { readonly id: string; readonly section: string }
  readonly basis: (typeof bases)[number]
}
export type Measure = {
  readonly id: string
  readonly how: string
  readonly min: number
  readonly max: number
  readonly unit: string
}
export type Card = {
  readonly name: string
  readonly kind: "block" | "part"
  readonly references: readonly unknown[]
  readonly rules: readonly Rule[]
  readonly measures: readonly Measure[]
  readonly instead?: readonly string[]
}
export type Check = { readonly card: string; readonly id: string; readonly rule: string }
export type Sheet = {
  readonly block: string
  readonly format: string
  readonly styles: readonly string[]
  readonly definition: string
  readonly checklist: string
  readonly rules: readonly Check[]
  readonly props: unknown
  readonly companion?: Companion
}

export class CardError extends Error {}

const registerFolder = "register"
const registerPath = "packages/taste/files/cards/register"
const cardsDir = () => nodePath().join(filesDir(), "cards")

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
  }
  const instead: unknown = card.instead
  if (instead !== undefined && !(Array.isArray(instead) && instead.every((id) => typeof id === "string")))
    throw new CardError(`${name} instead: name the part rules this card answers instead, as a list of rule ids`)
  for (const measure of (card.measures ?? []) as readonly Partial<Measure>[])
    if (!(typeof measure.min === "number" && typeof measure.max === "number" && measure.min <= measure.max))
      throw new CardError(`${name} ${String(measure.id)}: min and max must be numbers with min at most max`)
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

export const ownCode: DrawingCode = { block, sampleOf, styles, format: formats[0]!, doom }

const shown = ({ id: _id, children, ...layer }: doom.Resolved): unknown => ({ ...layer, children: children.map(shown) })

export function drawingsOf(name: string, { block, sampleOf, styles, format, doom }: DrawingCode = ownCode) {
  const measure = doom.measureWith({})
  return styles.map(({ id, theme }) => {
    const tree = block(name, sampleOf(name), { theme, size: format.size })
    const props = tree.props as doom.Props
    const atOrigin = { ...tree, props: { ...props, box: { ...props.box, x: 0, y: 0 } } }
    const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [atOrigin] }] })
    const slide = grown.slides[0]!
    return [
      id,
      {
        background: doom.slideBackground(grown.doom, slide),
        layers: doom.resolveSlide(grown.doom, slide, measure).map(shown),
      },
    ] as const
  })
}

export function checklistOf(name: string, all: ReadonlyMap<string, Card> = cards()): readonly Check[] {
  if (!all.has(name)) throw new CardError(`${name} has no card in packages/taste/files/cards`)
  const parts = partsOf(name).filter((part) => all.get(part)?.kind === "part")
  const instead = new Set(all.get(name)?.instead ?? [])
  const held = parts.flatMap((card) =>
    (all.get(card)?.rules ?? []).flatMap(({ id, rule }) => (instead.has(id) ? [] : [{ card, id, rule }])),
  )
  const parted = new Set(parts.flatMap((card) => (all.get(card)?.rules ?? []).map(({ id }) => id)))
  for (const id of instead)
    if (!parted.has(id)) throw new CardError(`${name} instead: ${id} is no rule on a part card this block draws with`)
  return [...(all.get(name)?.rules ?? []).map(({ id, rule }) => ({ card: name, id, rule })), ...held]
}

export function sheetOf(name: string, all: ReadonlyMap<string, Card> = cards(), format = ownCode.format): Sheet {
  const rules = checklistOf(name, all)
  const companion = companionOf(name)
  return {
    block: name,
    format: format.name,
    styles: ownCode.styles.map(({ id }) => id),
    definition: digest(drawingsOf(name, { ...ownCode, format })),
    checklist: digest(rules),
    rules,
    props: addressed(sampleOf(name)),
    ...(companion === undefined ? {} : { companion }),
  }
}
