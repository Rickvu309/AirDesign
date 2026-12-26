import { applyEdit, sharedFilm, shotOf } from "../history/index.js"
import { deckNode, descendantsOf, parentOf, propOf, slidesOf } from "../model/index.js"
import { type Author, type Doom, type Node, type Write, emptyDoom } from "../model/index.js"
import { type DeckValues, type Film, filmWriteKey, valueCells } from "../model/index.js"
import { type NodeId, readNodeId, rev } from "../model/index.js"
import type { ProblemRules } from "../findings/index.js"
import { limits } from "../model/index.js"
import type { Measure } from "../layout/index.js"
import type { Paint } from "../model/index.js"
import type { Geometry } from "../model/index.js"
import type { Layout, PlotPlace } from "../model/index.js"
import { type Axes, axisPlace, dataPath, rescaleOf } from "./redact-chart.js"
import { freshIds } from "./fresh-ids.js"
import { reworded } from "./redact-shot.js"
import { type Laid, grownTexts, laidOut } from "./redact-growth.js"
import type { Bound, Motion, NodeType, Pose, PropName } from "../model/index.js"
import type { Props, Theme } from "../model/index.js"
import { isRefusal } from "../model/index.js"
import { type Secrets, fitsName, fitsPart, leaks, secretsSteps } from "./redact-secrets.js"
import {
  type Draw,
  type PlaceholderVocabulary,
  needsPlaceholder,
  placeholderMaker,
  shortened,
} from "./placeholder-words.js"
import type { Text } from "../model/index.js"

export type Paragraphs = readonly (readonly string[])[]
export type RedactText = { readonly node: NodeId; readonly slide: number | null; readonly paragraphs: Paragraphs }
export type RedactName = {
  readonly node: NodeId
  readonly kind: NodeType
  readonly slide: number | null
  readonly name: string
}
export type Redactable = {
  readonly deck: string
  readonly slides: readonly string[]
  readonly texts: readonly RedactText[]
  readonly names: readonly RedactName[]
}

export type Placeholders = {
  readonly deck?: string
  readonly texts: ReadonlyMap<NodeId, Paragraphs>
  readonly names: ReadonlyMap<NodeId, string>
  readonly sensitive: readonly string[]
}

type RedactOptions = {
  readonly keepImages: boolean
  readonly measure: Measure
  readonly rules: ProblemRules
  readonly once: string
  readonly author: Author
  readonly vocabulary: PlaceholderVocabulary
  readonly draw: Draw
  readonly variables: ReadonlySet<string>
  readonly fonts: RedactFonts
}

type RedactFonts = {
  readonly served: (family: string) => boolean
  readonly fallback: { readonly heading: string; readonly body: string }
}

export type Redacted = {
  readonly doom: Doom
  readonly writes: readonly Write[]
  readonly ids: ReadonlyMap<NodeId, NodeId>
  readonly secrets: Secrets
  readonly texts: { readonly offered: number; readonly fallback: number; readonly shortened: number }
}

export const noPlaceholders: Placeholders = { texts: new Map(), names: new Map(), sensitive: [] }

export const placeholderSurface: Paint = { kind: "solid", color: { var: "background2" } }

const shares = [1, 0.8, 0.6, 0.4, 0.2, 0]
const redraws = 10

function cutsOf(text: Text): readonly number[] {
  const cuts = new Set([0, text.chars.length])
  for (const span of text.spans) cuts.add(span.end)
  for (let at = text.chars.indexOf("\n"); at >= 0; at = text.chars.indexOf("\n", at + 1)) cuts.add(at).add(at + 1)
  return [...cuts].sort((left, right) => left - right)
}

function paragraphsOf(text: Text): Paragraphs {
  const cuts = cutsOf(text)
  const paragraphs: string[][] = [[]]
  for (let at = 1; at < cuts.length; at += 1) {
    const part = text.chars.slice(cuts[at - 1], cuts[at])
    if (part === "\n") paragraphs.push([])
    else paragraphs.at(-1)!.push(part)
  }
  return paragraphs
}

const sameShape = (left: Paragraphs, right: Paragraphs): boolean =>
  left.length === right.length && left.every((parts, at) => parts.length === right[at]?.length)

function placeholderLink(link: string, live: ReadonlySet<NodeId>): string | undefined {
  const id = readNodeId(link)
  if (id !== undefined) return live.has(id) ? id : undefined
  return link.toLowerCase().startsWith("mailto:") ? "mailto:name@example.com" : "https://example.com"
}

function composed(text: Text, paragraphs: Paragraphs, live: ReadonlySet<NodeId>): Text {
  const cuts = cutsOf(text)
  const moved = new Map<number, number>([[0, 0]])
  const flat = paragraphs.flatMap((parts, at) => (at === 0 ? [...parts] : ["\n", ...parts]))
  let chars = ""
  for (let at = 1; at < cuts.length; at += 1) {
    chars += flat[at - 1] ?? ""
    moved.set(cuts[at]!, chars.length)
  }
  const spans = text.spans.map(({ link, ...span }) => {
    const kept = link === undefined ? undefined : placeholderLink(link, live)
    return { ...span, end: moved.get(span.end)!, ...(kept === undefined ? {} : { link: kept }) }
  })
  return { ...text, chars, spans }
}

function liveTree(doom: Doom): readonly Node[] {
  const deck = deckNode(doom)
  return deck === undefined ? [] : [deck, ...descendantsOf(doom, deck.id)]
}

function slideIndex(doom: Doom): ReadonlyMap<NodeId, number> {
  const index = new Map<NodeId, number>()
  slidesOf(doom).forEach((slide, at) => {
    index.set(slide.id, at)
    for (const node of descendantsOf(doom, slide.id)) index.set(node.id, at)
  })
  return index
}

const titleOf = (doom: Doom, slide: NodeId): string =>
  propOf(
    descendantsOf(doom, slide).find((node) => propOf(node, "role") === "title"),
    "text",
  )?.chars ?? ""

export function redactable(doom: Doom): Redactable {
  const slides = slideIndex(doom)
  const texts: RedactText[] = []
  const names: RedactName[] = []
  for (const node of liveTree(doom)) {
    const slide = slides.get(node.id) ?? null
    const text = propOf(node, "text")
    if (text !== undefined && text.chars !== "") texts.push({ node: node.id, slide, paragraphs: paragraphsOf(text) })
    const name = propOf(node, "name")
    if (name !== undefined && node.type !== "deck") names.push({ node: node.id, kind: node.type, slide, name })
  }
  return {
    deck: propOf(deckNode(doom), "name") ?? "",
    slides: slidesOf(doom).map((slide) => titleOf(doom, slide.id)),
    texts,
    names,
  }
}

function* redactSecrets(
  source: Redactable,
  reported: readonly string[],
  common: readonly string[],
): Generator<void, Secrets> {
  return yield* secretsSteps(
    [
      source.deck,
      ...source.names.map(({ name }) => name),
      ...source.texts.flatMap(({ paragraphs }) => paragraphs.flatMap((parts) => [parts.join("")])),
    ],
    reported,
    new Set(common.map((word) => word.toLowerCase())),
  )
}

function fallbackParts(plan: Plan, node: NodeId, paragraphs: Paragraphs, share: number): Paragraphs {
  let index = 0
  return paragraphs.map((parts) =>
    parts.map((part) => {
      index += 1
      if (!needsPlaceholder(part)) return part
      const words = plan.fallback(node, index, part)
      return share >= 1 ? words : shortened(words, share)
    }),
  )
}

function offeredFits(source: Paragraphs, offered: Paragraphs | undefined, secrets: Secrets): offered is Paragraphs {
  return (
    offered !== undefined &&
    sameShape(source, offered) &&
    source.every((parts, row) => parts.every((part, at) => fitsPart(part, offered[row]![at]!, secrets)))
  )
}

function paints(list: readonly Paint[], keepImages: boolean): readonly Paint[] {
  return list.map((paint) => {
    if (paint.kind !== "image" || keepImages) return paint
    const { opacity, visible } = paint
    return {
      ...placeholderSurface,
      ...(opacity === undefined ? {} : { opacity }),
      ...(visible === undefined ? {} : { visible }),
    }
  })
}

type Plan = {
  readonly source: Doom
  readonly offered: Placeholders
  readonly secrets: Secrets
  readonly keepImages: boolean
  readonly accepted: ReadonlySet<NodeId>
  readonly untitled: string
  readonly draw: Draw
  readonly variables: ReadonlySet<string>
  readonly fonts: RedactFonts
  readonly fallback: (node: NodeId, index: number, chars: string) => string
  readonly forget: (node: NodeId) => void
  readonly axes: (frame: NodeId) => Axes
  readonly kit: ReadonlySet<NodeId>
  readonly path: (node: NodeId, d: string) => string
  readonly film: ReturnType<typeof sharedFilm>
}

type Origin = Props["origin"]

type Field = {
  readonly plan: Plan
  readonly node: Node
  readonly stage: number
  readonly live: ReadonlySet<NodeId>
}

type FieldRule = "keep" | "drop" | "structure" | ((value: never, field: Field) => unknown)

function plotParent(plan: Plan, node: Node): Axes {
  const parent = parentOf(node)
  return parent == null ? {} : plan.axes(parent.id)
}

const nameRule = (value: string, { plan, node }: Field): string | undefined => {
  if (node.type === "deck") {
    const offered = plan.offered.deck
    return offered !== undefined && fitsName(offered, plan.secrets, limits.name) ? offered.trim() : plan.untitled
  }
  const offered = plan.offered.names.get(node.id)
  return value !== undefined && offered !== undefined && fitsName(offered, plan.secrets, limits.name)
    ? offered.trim()
    : undefined
}

const textRule = (text: Text, { plan, node, stage, live }: Field): Text => {
  const source = paragraphsOf(text)
  const offered = stage === 0 && plan.accepted.has(node.id)
  const fallback = () => fallbackParts(plan, node.id, source, shares[Math.max(0, stage - 1)] ?? 0)
  let chosen = offered ? plan.offered.texts.get(node.id)! : fallback()
  const joined = () => chosen.flat().join("")
  const parts = source.flat().length
  for (let tries = 0; !offered && parts > 1 && tries < redraws && leaks(joined(), plan.secrets); tries += 1) {
    plan.forget(node.id)
    chosen = fallback()
  }
  const made = composed(text, chosen, live)
  return {
    ...made,
    spans: made.spans.map(({ font, ...span }) =>
      font === undefined || plan.fonts.served(font) ? { ...span, ...(font === undefined ? {} : { font }) } : span,
    ),
  }
}

const themeRule = (theme: Theme, { plan }: Field): Theme => {
  const { served, fallback } = plan.fonts
  return {
    ...theme,
    fonts: {
      heading: served(theme.fonts.heading) ? theme.fonts.heading : fallback.heading,
      body: served(theme.fonts.body) ? theme.fonts.body : fallback.body,
    },
  }
}

const boundRule = (bound: Bound, { plan }: Field): Bound | undefined => {
  const kept = Object.entries(bound).filter(([, name]) => plan.variables.has(name))
  return kept.length === 0 ? undefined : Object.fromEntries(kept)
}

const layoutRule = (layout: Layout, { plan, node }: Field): Layout => {
  if (layout.mode !== "plot" || plan.kit.has(node.id)) return layout
  const axes = plan.axes(node.id)
  return {
    ...layout,
    x: axes.x === undefined ? layout.x : { kind: "linear", ...axes.x.to },
    y: axes.y === undefined ? layout.y : { kind: "linear", ...axes.y.to },
  }
}

const plotRule = (plot: PlotPlace, { plan, node }: Field): PlotPlace => {
  if (plan.kit.has(node.id)) return plot
  const axes = plotParent(plan, node)
  const x = axisPlace(plot.x, axes.x, plan.draw)
  const y = axisPlace(plot.y, axes.y, plan.draw)
  return { ...plot, ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }) }
}

const geometryRule = (geometry: Geometry, { plan, node }: Field): Geometry =>
  geometry.kind === "path" && !plan.kit.has(node.id) && plottedFrame(plan.source, node)
    ? { ...geometry, d: plan.path(node.id, geometry.d) }
    : geometry

function plottedFrame(doom: Doom, node: Node): boolean {
  const parent = parentOf(node)
  return parent != null && propOf(doom.nodes.get(parent.id), "layout")?.mode === "plot"
}

const originRule = (origin: Origin, { plan, node }: Field): Origin | undefined => {
  const shot = shotOf(node)
  if (shot === undefined) return undefined
  let index = 0
  const props = reworded(plan.film.shot(shot), (chars) => {
    index += 1
    return needsPlaceholder(chars) ? plan.fallback(node.id, index, chars) : chars
  })
  return { ...origin, props: props as unknown as Origin["props"] }
}

const motionRule = (motion: Motion, { plan, node }: Field): Motion => {
  let index = 0
  const pose = <P extends Pose>({ count: _count, word: _word, text, ...kept }: P) => {
    index += 1
    if (text === undefined) return kept
    const words = plan.fallback(node.id, -index, text)
    return { ...kept, text: shortened(words, Math.min(1, 400 / words.length)) }
  }
  return {
    ...motion,
    moves: motion.moves
      .filter(({ part }) => part === undefined)
      .map(({ from, to, steps, ...move }) => ({
        ...move,
        ...(from === undefined ? {} : { from: pose(from) }),
        ...(to === undefined ? {} : { to: pose(to) }),
        ...(steps === undefined ? {} : { steps: steps.map((step) => ({ ...pose(step), at: step.at })) }),
      })),
  }
}

export const redactionRules = {
  type: "structure",
  parent: "structure",
  name: nameRule,
  hidden: "keep",
  locked: "keep",
  box: "keep",
  sizing: "keep",
  cell: "keep",
  plot: plotRule,
  graph: "keep",
  absolute: "keep",
  opacity: "keep",
  fills: (list: readonly Paint[], { plan }: Field) => paints(list, plan.keepImages),
  strokes: (list: readonly Paint[], { plan }: Field) => paints(list, plan.keepImages),
  stroke: "keep",
  radius: "keep",
  effects: "keep",
  geometry: geometryRule,
  text: textRule,
  layout: layoutRule,
  clip: "keep",
  mask: "keep",
  link: (link: string, { live }: Field) => placeholderLink(link, live),
  role: "keep",
  notes: "drop",
  transition: "keep",
  skipped: "keep",
  motion: motionRule,
  timing: "keep",
  theme: themeRule,
  size: "keep",
  product: "keep",
  nameFollows: "keep",
  language: "keep",
  origin: originRule,
  bound: boundRule,
  hand: "drop",
  definitions: "drop",
  values: "keep",
  film: (_film: Film, { plan }: Field) => plan.film.film,
} as const satisfies { readonly [K in PropName]: FieldRule }

function redactedValue(field: Field, prop: string, value: unknown): unknown {
  const rule: FieldRule | undefined = (redactionRules as Readonly<Record<string, FieldRule>>)[prop]
  if (rule === undefined || rule === "drop" || rule === "structure") return undefined
  if (rule === "keep") return value
  return rule(value as never, field)
}

function kitNodes(source: Doom): ReadonlySet<NodeId> {
  const kit = new Set<NodeId>()
  for (const node of liveTree(source))
    if (propOf(node, "origin") !== undefined)
      for (const each of [node, ...descendantsOf(source, node.id)]) kit.add(each.id)
  return kit
}

function planOf(
  source: Doom,
  offered: Placeholders,
  secrets: Secrets,
  accepted: ReadonlySet<NodeId>,
  options: RedactOptions,
): Plan {
  const make = placeholderMaker(options.vocabulary, options.draw)
  const words = new Map<NodeId, Map<number, string>>()
  const axes = new Map<NodeId, Axes>()
  const paths = new Map<NodeId, string>()
  return {
    source,
    offered,
    secrets,
    keepImages: options.keepImages,
    accepted,
    untitled: options.vocabulary.untitled,
    kit: kitNodes(source),
    film: sharedFilm(source, { files: options.keepImages }),
    draw: options.draw,
    variables: options.variables,
    fonts: options.fonts,
    fallback: (node, index, chars) => {
      const held = words.get(node) ?? new Map<number, string>()
      words.set(node, held)
      if (!held.has(index)) {
        let made = make(chars)
        for (let tries = 0; tries < redraws && leaks(made, secrets); tries += 1) made = make(chars)
        held.set(index, made)
      }
      return held.get(index)!
    },
    forget: (node) => {
      words.delete(node)
    },
    axes: (frame) => {
      if (!axes.has(frame)) {
        const layout = propOf(source.nodes.get(frame), "layout")
        const x = layout?.mode === "plot" ? rescaleOf(layout.x, options.draw) : undefined
        const y = layout?.mode === "plot" ? rescaleOf(layout.y, options.draw) : undefined
        axes.set(frame, { ...(x === undefined ? {} : { x }), ...(y === undefined ? {} : { y }) })
      }
      return axes.get(frame)!
    },
    path: (node, d) => {
      if (!paths.has(node)) paths.set(node, dataPath(d, options.draw))
      return paths.get(node)!
    },
  }
}

function* writesOf(plan: Plan, stages: ReadonlyMap<NodeId, number>): Generator<void, readonly Write[]> {
  const nodes = liveTree(plan.source)
  const live = new Set(nodes.map((node) => node.id))
  const writes: Write[] = []
  for (const node of nodes) {
    writes.push({ node: node.id, prop: "type", value: node.type })
    const parent = propOf(node, "parent")
    if (parent != null) writes.push({ node: node.id, prop: "parent", value: parent })
    const field: Field = { plan, node, stage: stages.get(node.id) ?? 0, live }
    const fields = Object.entries(node.type === "deck" ? { name: undefined, ...node } : node)
    for (const [prop, value] of fields) {
      if (value === undefined && !(prop === "name" && node.type === "deck")) continue
      const redacted = redactedValue(field, prop, value)
      if (redacted !== undefined && prop === "values") writes.push(...valueCells(node.id, redacted as DeckValues))
      else if (redacted !== undefined && prop === "film")
        for (const [entry, held] of Object.entries(redacted as Film))
          writes.push({ node: node.id, prop: filmWriteKey(entry), value: held })
      else if (redacted !== undefined) writes.push({ node: node.id, prop: prop as Write["prop"], value: redacted })
    }
    if (propOf(node, "text") !== undefined) yield
  }
  return writes
}

function liveSlides(doom: Doom): readonly NodeId[] {
  return liveTree(doom).flatMap((node) => (node.type === "slide" ? [node.id] : []))
}

function landed(writes: readonly Write[], options: RedactOptions) {
  const doom = applyEdit(emptyDoom, { once: options.once, author: options.author, writes, rev: rev(1) })
  if (isRefusal(doom)) throw new Error(`redacted deck refused: ${JSON.stringify(doom)}`)
  return { doom, writes }
}

function* built(plan: Plan, stages: ReadonlyMap<NodeId, number>, options: RedactOptions) {
  return landed(yield* writesOf(plan, stages), options)
}

export function redactDeck(source: Doom, offered: Placeholders, options: RedactOptions): Redacted {
  const steps = redactDeckSteps(source, offered, options)
  for (;;) {
    const step = steps.next()
    if (step.done === true) return step.value
  }
}

export function* redactDeckSteps(
  source: Doom,
  offered: Placeholders,
  options: RedactOptions,
): Generator<void, Redacted> {
  const redactabled = redactable(source)
  const secrets = yield* redactSecrets(redactabled, offered.sensitive, options.vocabulary.common)
  const accepted = new Set<NodeId>()
  for (const { node, paragraphs } of redactabled.texts) {
    if (offeredFits(paragraphs, offered.texts.get(node), secrets)) accepted.add(node)
    yield
  }
  const plan = planOf(source, offered, secrets, accepted, options)
  const stages = new Map<NodeId, number>(
    redactabled.texts.map(({ node }) => [node, accepted.has(node) ? 0 : 1] as const),
  )
  const before = new Map<NodeId, Laid>()
  for (const slide of liveSlides(source)) {
    before.set(slide, yield* laidOut(source, slide, options))
    yield
  }
  let result = yield* built(plan, stages, options)
  yield
  for (let round = 0; round <= shares.length; round += 1) {
    const grown = [...(yield* grownTexts(source, before, result.doom, liveSlides(result.doom), options))].filter(
      (node) => (stages.get(node) ?? 0) < shares.length,
    )
    if (grown.length === 0) break
    for (const node of grown) stages.set(node, (stages.get(node) ?? 0) + 1)
    result = yield* built(plan, stages, options)
    yield
  }
  const fresh = freshIds(result.writes, liveTree(source), options.draw)
  const finals = [...stages.values()]
  return {
    ...landed(fresh.writes, options),
    ids: fresh.ids,
    secrets,
    texts: {
      offered: finals.filter((stage) => stage === 0).length,
      fallback: finals.filter((stage) => stage > 0).length,
      shortened: finals.filter((stage) => stage > 1).length,
    },
  }
}
