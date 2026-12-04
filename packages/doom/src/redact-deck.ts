import { applyEdit } from "./apply-edit.js"
import { deckOf as deckLook } from "./deck-of.js"
import { deckOf, descendantsOf, propOf, slidesOf } from "./doom-walk.js"
import { type Author, type Doom, type Node, type Write, emptyDoom } from "./doom.js"
import { type NodeId, readNodeId, rev } from "./ids.js"
import { type LayoutProblem, type ProblemRules, layoutProblems } from "./layout-problems.js"
import { limits } from "./limits.js"
import type { Measure } from "./measure.js"
import type { Paint } from "./paint.js"
import type { NodeType } from "./props.js"
import { isRefusal } from "./refusal.js"
import { type Secrets, fitsName, fitsPart, secretsOf } from "./redact-secrets.js"
import { hasWords, placeholderWords, shortened } from "./placeholder-words.js"
import { solveLayout } from "./solve-layout.js"
import type { Text } from "./text.js"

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

export type RedactOptions = {
  readonly keepImages: boolean
  readonly measure: Measure
  readonly rules: ProblemRules
  readonly once: string
  readonly author: Author
}

export type Redacted = {
  readonly doom: Doom
  readonly writes: readonly Write[]
  readonly secrets: Secrets
  readonly texts: { readonly offered: number; readonly fallback: number; readonly shortened: number }
}

export const noPlaceholders: Placeholders = { texts: new Map(), names: new Map(), sensitive: [] }

export const untitledTemplate = "Untitled template"
export const placeholderSurface: Paint = { kind: "solid", color: { var: "background2" } }

const shares = [1, 0.8, 0.6, 0.4, 0.2, 0]
const slack = 0.5

function cutsOf(text: Text): readonly number[] {
  const cuts = new Set([0, text.chars.length])
  for (const span of text.spans) cuts.add(span.end)
  for (let at = text.chars.indexOf("\n"); at >= 0; at = text.chars.indexOf("\n", at + 1)) cuts.add(at).add(at + 1)
  return [...cuts].sort((left, right) => left - right)
}

export function paragraphsOf(text: Text): Paragraphs {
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
  const deck = deckOf(doom)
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
    deck: propOf(deckOf(doom), "name") ?? "",
    slides: slidesOf(doom).map((slide) => titleOf(doom, slide.id)),
    texts,
    names,
  }
}

export function redactSecrets(source: Redactable, reported: readonly string[]): Secrets {
  return secretsOf(
    [
      source.deck,
      ...source.names.map(({ name }) => name),
      ...source.texts.flatMap(({ paragraphs }) => paragraphs.flatMap((parts) => [parts.join("")])),
    ],
    reported,
  )
}

function fallbackParts(node: NodeId, paragraphs: Paragraphs, share: number): Paragraphs {
  let index = 0
  return paragraphs.map((parts) =>
    parts.map((part) => {
      index += 1
      if (!hasWords(part)) return part
      const words = placeholderWords(part, `${node}/${String(index)}`)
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
}

function redactedValue(
  plan: Plan,
  node: Node,
  prop: string,
  value: unknown,
  stage: number,
  live: ReadonlySet<NodeId>,
): unknown {
  if (prop === "notes" || prop === "origin") return undefined
  if (prop === "name") {
    if (node.type === "deck") {
      const offered = plan.offered.deck
      return offered !== undefined && fitsName(offered, plan.secrets, limits.name) ? offered.trim() : untitledTemplate
    }
    const offered = plan.offered.names.get(node.id)
    return offered !== undefined && fitsName(offered, plan.secrets, limits.name) ? offered.trim() : undefined
  }
  if (prop === "text") {
    const text = value as Text
    const source = paragraphsOf(text)
    const chosen =
      stage === 0 && plan.accepted.has(node.id)
        ? plan.offered.texts.get(node.id)!
        : fallbackParts(node.id, source, shares[Math.max(0, stage - 1)] ?? 0)
    return composed(text, chosen, live)
  }
  if (prop === "link") return placeholderLink(value as string, live)
  if (prop === "fills" || prop === "strokes") return paints(value as readonly Paint[], plan.keepImages)
  return value
}

function writesOf(plan: Plan, stages: ReadonlyMap<NodeId, number>): readonly Write[] {
  const nodes = liveTree(plan.source)
  const live = new Set(nodes.map((node) => node.id))
  const writes: Write[] = []
  for (const node of nodes) {
    const fields = Object.entries({ name: undefined, ...node }).filter(
      ([prop]) => prop !== "id" && prop !== "rev" && prop !== "type" && prop !== "parent",
    )
    writes.push({ node: node.id, prop: "type", value: node.type })
    const parent = propOf(node, "parent")
    if (parent != null) writes.push({ node: node.id, prop: "parent", value: parent })
    for (const [prop, value] of fields) {
      if (value === undefined && !(prop === "name" && node.type === "deck")) continue
      const redacted = redactedValue(plan, node, prop, value, stages.get(node.id) ?? 0, live)
      if (redacted !== undefined) writes.push({ node: node.id, prop: prop as Write["prop"], value: redacted })
    }
  }
  return writes
}

const overflowNeeds = (problems: readonly LayoutProblem[]): ReadonlyMap<NodeId, number> =>
  new Map(problems.flatMap((problem) => (problem.code === "overflow" ? [[problem.node, problem.need] as const] : [])))

function liveSlides(doom: Doom): readonly NodeId[] {
  return liveTree(doom).flatMap((node) => (node.type === "slide" ? [node.id] : []))
}

type Laid = {
  readonly boxes: ReadonlyMap<NodeId, { readonly w: number; readonly h: number }>
  readonly needs: ReadonlyMap<NodeId, number>
}

function laidOut(doom: Doom, slide: NodeId, options: RedactOptions): Laid {
  return {
    boxes: new Map(solveLayout(doom, slide, options.measure)),
    needs: overflowNeeds(layoutProblems(doom, [slide], options.measure, options.rules)),
  }
}

function measuredGrowth(source: Text, redacted: Text, width: number, doom: Doom, measure: Measure): boolean {
  const { theme } = deckLook(doom)
  const pad = (source.padding?.l ?? 0) + (source.padding?.r ?? 0)
  const room = source.resize === "widthAndHeight" || source.wrap === "none" ? null : Math.max(1, width - pad)
  const was = measure(source, theme, room)
  const now = measure(redacted, theme, room)
  return now.w > was.w + slack || now.h > was.h + slack
}

function grownTexts(
  source: Doom,
  before: ReadonlyMap<NodeId, Laid>,
  redacted: Doom,
  options: RedactOptions,
): ReadonlySet<NodeId> {
  const grown = new Set<NodeId>()
  for (const slide of liveSlides(redacted)) {
    const was = before.get(slide)!
    const now = laidOut(redacted, slide, options)
    for (const node of descendantsOf(redacted, slide)) {
      const text = propOf(node, "text")
      const sourceText = propOf(source.nodes.get(node.id), "text")
      if (text === undefined || sourceText === undefined) continue
      const box = was.boxes.get(node.id) ?? propOf(node, "box") ?? { w: 0, h: 0 }
      const after = now.boxes.get(node.id) ?? box
      const need = now.needs.get(node.id)
      if (
        after.w > box.w + slack ||
        after.h > box.h + slack ||
        (need !== undefined && need > (was.needs.get(node.id) ?? 0) + slack) ||
        measuredGrowth(sourceText, text, box.w, source, options.measure)
      )
        grown.add(node.id)
    }
  }
  return grown
}

function built(plan: Plan, stages: ReadonlyMap<NodeId, number>, options: RedactOptions) {
  const writes = writesOf(plan, stages)
  const doom = applyEdit(emptyDoom, { once: options.once, author: options.author, writes, rev: rev(1) })
  if (isRefusal(doom)) throw new Error(`redacted deck refused: ${JSON.stringify(doom)}`)
  return { doom, writes }
}

export function redactDeck(source: Doom, offered: Placeholders, options: RedactOptions): Redacted {
  const redactabled = redactable(source)
  const secrets = redactSecrets(redactabled, offered.sensitive)
  const accepted = new Set(
    redactabled.texts.flatMap(({ node, paragraphs }) =>
      offeredFits(paragraphs, offered.texts.get(node), secrets) ? [node] : [],
    ),
  )
  const plan: Plan = { source, offered, secrets, keepImages: options.keepImages, accepted }
  const stages = new Map<NodeId, number>(
    redactabled.texts.map(({ node }) => [node, accepted.has(node) ? 0 : 1] as const),
  )
  const before = new Map(liveSlides(source).map((slide) => [slide, laidOut(source, slide, options)] as const))
  let result = built(plan, stages, options)
  for (let round = 0; round <= shares.length; round += 1) {
    const grown = [...grownTexts(source, before, result.doom, options)].filter(
      (node) => (stages.get(node) ?? 0) < shares.length,
    )
    if (grown.length === 0) break
    for (const node of grown) stages.set(node, (stages.get(node) ?? 0) + 1)
    result = built(plan, stages, options)
  }
  const finals = [...stages.values()]
  return {
    ...result,
    secrets,
    texts: {
      offered: finals.filter((stage) => stage === 0).length,
      fallback: finals.filter((stage) => stage > 0).length,
      shortened: finals.filter((stage) => stage > 1).length,
    },
  }
}
