import { budgeted, printsOf, threadMs } from "@airdesign/agent"
import { fileWords } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { resolveFont } from "@airdesign/fonts"
import { newDeckTheme, placeholderWords, problemRules, variablesOf } from "@airdesign/taste"
import { askCeiling, askCost } from "@airdesign/usage"
import { randomInt } from "node:crypto"

import { admitCaller } from "../account/caller-log.js"
import type { RedactTemplate } from "../doom/redact-template.js"
import { type Fonts, servedFontMetrics } from "../platform/font-metrics.js"
import type { Sql } from "../platform/pool.js"
import type { AiraSettings } from "./aira.js"
import type { AiraLimits } from "./aira-limits.js"
import type { JsonAnswer, JsonAsk, JsonCall } from "./anthropic-transport.js"
import { rebuildLimits, rebuiltBlockSteps } from "./template-blocks.js"
import { chargeAsked, roomToAsk } from "./template-spend.js"

const redactionModel = "claude-haiku-5-5"
const redactionTimeBox = 4_500

const measureBudget = 1_000
const turn = () => new Promise<void>((resolve) => setImmediate(resolve))
const placeholderChars =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,:;!?%$€£&()/+-\u2013\u2014'’“”"
const redactionAuthor: doom.Author = { kind: "person", id: "airdesign" }
const chunkChars = 3_000
export const modelChars = 24_000
export const modelChunks = 8
const tagLimit = 5
const outlineLength = 60

export type RedactionHost = {
  readonly db: Sql
  readonly now: () => number
  readonly model: { readonly ask: JsonAsk; readonly key: string; readonly limits?: AiraLimits } | undefined
  readonly measure?: doom.Measure
  readonly timeBox?: number
  readonly draw?: doom.Draw
  readonly cpu?: () => number
}

type RedactionOptions = {
  readonly keepImages: boolean
  readonly once: string
  readonly author: doom.Author
}

export type TemplateRedaction = {
  readonly doom: doom.Doom
  readonly writes: readonly doom.Write[]
  readonly name: string
  readonly description: ""
  readonly tags: readonly string[]
  readonly slideOutline: readonly string[]
  readonly placeholders: "model" | "fallback"
}

type FileWords = (typeof fileWords)[doom.Product]

const contentRules = ({ unit, file }: FileWords) =>
  [
    `You turn a person's ${unit} ${file} into a reusable template. Replace every piece of content with a realistic placeholder of the same kind, so the template looks finished but keeps nothing from the original.`,
    "Each text arrives as paragraphs of parts, where a part is one style run. Return the same paragraphs and parts in the same order. A part must be no longer than the part it replaces, and close to its length. Keep a part's leading and trailing spaces.",
    "Replace every name of a person, company, product, place, project or client, every email and web address, and every number. A number keeps its digit count and format but changes its digits: $18.4M can become $26.1M, and 214% can become 137%.",
    "A part with no letters or digits stays exactly as it is. Keep each text's language. Generic headings such as Agenda or Team may stay.",
    `Give each layer or ${unit} a short generic name for its role, such as Revenue chart or Client logo.`,
    "List in sensitive every name, term and number from the original that must never appear in the template.",
  ].join("\n")

const deckRules = ({ unit, file }: FileWords) =>
  [
    `You name a ${unit} template made from a person's ${file}, without any name, term or number from the original.`,
    `Give a short generic template name, up to five lowercase tags someone would search for, and each ${unit}'s job in two to five words, one entry per ${unit} in order.`,
    "List in sensitive every name, term and number from the original that must never appear.",
  ].join("\n")

const strings = { type: "array", items: { type: "string" } } as const

const chunkSchema = {
  type: "object",
  additionalProperties: false,
  required: ["texts", "names", "sensitive"],
  properties: {
    texts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "paragraphs"],
        properties: { id: { type: "string" }, paragraphs: { type: "array", items: strings } },
      },
    },
    names: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name"],
        properties: { id: { type: "string" }, name: { type: "string" } },
      },
    },
    sensitive: strings,
  },
} as const

const deckSchema = {
  type: "object",
  additionalProperties: false,
  required: ["name", "tags", "slideOutline", "sensitive"],
  properties: { name: { type: "string" }, tags: strings, slideOutline: strings, sensitive: strings },
} as const

type Chunk = { readonly texts: readonly doom.RedactText[]; readonly names: readonly doom.RedactName[] }

type DeckAnswer = {
  readonly name?: string
  readonly tags: readonly string[]
  readonly slideOutline: readonly string[]
  readonly sensitive: readonly string[]
}

type Asked = { readonly placeholders: doom.Placeholders; readonly deck: DeckAnswer | undefined }

const sizeOf = (chunk: Chunk): number =>
  chunk.texts.reduce((total, text) => total + text.paragraphs.flat().join("").length, 0) +
  chunk.names.reduce((total, name) => total + name.name.length, 0)

const randomScale = 2 ** 47
const cryptoDraw: doom.Draw = () => randomInt(randomScale) / randomScale

function capped(chunks: readonly Chunk[], spent: number): readonly Chunk[] {
  const kept: Chunk[] = []
  let sent = spent
  for (const chunk of chunks) {
    sent += sizeOf(chunk)
    if (kept.length >= modelChunks || sent > modelChars) break
    kept.push(chunk)
  }
  return kept
}

function deckRequest(source: doom.Redactable) {
  const name = [...source.deck].slice(0, modelChars).join("")
  const slides: string[] = []
  let chars = name.length
  for (const title of source.slides) {
    if (chars + title.length > modelChars) break
    slides.push(title)
    chars += title.length
  }
  return { request: { name, slides }, chars }
}

function chunksOf(source: doom.Redactable): readonly Chunk[] {
  const slides = [...new Set([...source.texts, ...source.names].map(({ slide }) => slide))]
  const chunks: Chunk[] = []
  for (const slide of slides) {
    const next: Chunk = {
      texts: source.texts.filter((text) => text.slide === slide),
      names: source.names.filter((name) => name.slide === slide),
    }
    const last = chunks.at(-1)
    if (last !== undefined && sizeOf(last) + sizeOf(next) <= chunkChars)
      chunks[chunks.length - 1] = { texts: [...last.texts, ...next.texts], names: [...last.names, ...next.names] }
    else chunks.push(next)
  }
  return chunks
}

const record = (raw: unknown): Readonly<Record<string, unknown>> =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}

const textList = (raw: unknown): readonly string[] =>
  Array.isArray(raw) ? raw.filter((each): each is string => typeof each === "string") : []

const paragraphsFrom = (raw: unknown): doom.Paragraphs | undefined =>
  Array.isArray(raw) && raw.every((parts) => Array.isArray(parts) && parts.every((part) => typeof part === "string"))
    ? (raw as doom.Paragraphs)
    : undefined

function readChunk(raw: unknown, chunk: Chunk): Pick<doom.Placeholders, "texts" | "names" | "sensitive"> {
  const answer = record(raw)
  const textIds = new Set<string>(chunk.texts.map(({ node }) => node))
  const nameIds = new Set<string>(chunk.names.map(({ node }) => node))
  const texts = new Map<doom.NodeId, doom.Paragraphs>()
  const names = new Map<doom.NodeId, string>()
  for (const each of Array.isArray(answer.texts) ? answer.texts : []) {
    const { id, paragraphs } = record(each)
    const read = paragraphsFrom(paragraphs)
    if (typeof id === "string" && textIds.has(id) && read !== undefined) texts.set(id as doom.NodeId, read)
  }
  for (const each of Array.isArray(answer.names) ? answer.names : []) {
    const { id, name } = record(each)
    if (typeof id === "string" && nameIds.has(id) && typeof name === "string") names.set(id as doom.NodeId, name)
  }
  return { texts, names, sensitive: textList(answer.sensitive) }
}

function readDeck(raw: unknown): DeckAnswer {
  const answer = record(raw)
  return {
    ...(typeof answer.name === "string" ? { name: answer.name } : {}),
    tags: textList(answer.tags),
    slideOutline: textList(answer.slideOutline),
    sensitive: textList(answer.sensitive),
  }
}

const askedMost = 8_000

type Asks = { readonly deck: JsonCall; readonly chunks: readonly { readonly call: JsonCall; readonly chunk: Chunk }[] }

function asksOf(source: doom.Redactable, words: FileWords): Asks {
  const deckAsk = deckRequest(source)
  const call = (system: string, user: unknown, schema: Readonly<Record<string, unknown>>): JsonCall => ({
    model: redactionModel,
    max_tokens: askedMost,
    system,
    user: JSON.stringify(user),
    schema,
  })
  return {
    deck: call(deckRules(words), deckAsk.request, deckSchema),
    chunks: capped(chunksOf(source), deckAsk.chars).map((chunk) => ({
      chunk,
      call: call(
        contentRules(words),
        {
          texts: chunk.texts.map(({ node, paragraphs }) => ({ id: node, paragraphs })),
          names: chunk.names.map(({ node, kind, name }) => ({
            id: node,
            kind: kind === "slide" ? words.unit : kind,
            name,
          })),
        },
        chunkSchema,
      ),
    })),
  }
}

const callsOf = (asks: Asks): readonly JsonCall[] => [asks.deck, ...asks.chunks.map(({ call }) => call)]

const ceilingOf = (call: JsonCall): number =>
  askCeiling(
    call.model,
    doom.bytesOf(call.system) + doom.bytesOf(call.user) + doom.bytesOf(JSON.stringify(call.schema)),
    call.max_tokens,
  )

const heldOf = (asks: Asks): number => callsOf(asks).reduce((total, call) => total + ceilingOf(call), 0)

const costOf = (call: JsonCall, answer: PromiseSettledResult<JsonAnswer>): number =>
  answer.status === "fulfilled" ? askCost(call.model, answer.value.usage) : ceilingOf(call)

async function askModel(
  model: NonNullable<RedactionHost["model"]>,
  asks: Asks,
  timeBox: number,
): Promise<Asked & { readonly spent: number }> {
  const signal = AbortSignal.timeout(timeBox)
  const calls = callsOf(asks)
  const settled = await Promise.allSettled(calls.map((call) => model.ask(call, model.key, signal)))
  const [deck, ...answers] = settled
  const read = answers.flatMap((answer, at) =>
    answer.status === "fulfilled" ? [readChunk(answer.value.answer, asks.chunks[at]!.chunk)] : [],
  )
  const deckAnswer = deck?.status === "fulfilled" ? readDeck(deck.value.answer) : undefined
  return {
    spent: settled.reduce((total, answer, at) => total + costOf(calls[at]!, answer), 0),
    deck: deckAnswer,
    placeholders: {
      ...(deckAnswer?.name === undefined ? {} : { deck: deckAnswer.name }),
      texts: new Map(read.flatMap(({ texts }) => [...texts])),
      names: new Map(read.flatMap(({ names }) => [...names])),
      sensitive: [...read.flatMap(({ sensitive }) => sensitive), ...(deckAnswer?.sensitive ?? [])],
    },
  }
}

const tagShape = /^[\p{Ll}\p{Lo}\p{N}][\p{Ll}\p{Lo}\p{N} -]{0,23}$/u

function tagsFrom(answer: DeckAnswer | undefined, secrets: doom.Secrets): readonly string[] {
  const tags = (answer?.tags ?? [])
    .map((tag) => tag.trim())
    .filter((tag) => tagShape.test(tag) && !doom.leaks(tag, secrets))
  return [...new Set(tags)].slice(0, tagLimit)
}

const plural = (count: number, word: string): string => `${String(count)} ${word}${count === 1 ? "" : "s"}`

function listed(parts: readonly string[], none: string): string {
  if (parts.length <= 1) return parts[0] ?? none
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)!}`
}

function slideMakeup(source: doom.Doom, slide: doom.Node, { unit }: FileWords): string {
  const layers = [slide, ...doom.descendantsOf(source, slide.id)]
  const pictured = (node: doom.Node) =>
    doom.propOf(node, "role") === "picture" ||
    (doom.propOf(node, "fills") ?? []).some((paint) => paint.kind === "image")
  const titled = layers.some((node) => doom.propOf(node, "role") === "title")
  const texts = layers.filter(
    (node) => doom.propOf(node, "text") !== undefined && doom.propOf(node, "role") !== "title",
  ).length
  const pictures = layers.filter(pictured).length
  return listed(
    [
      ...(titled ? ["Title"] : []),
      ...(texts > 0 ? [plural(texts, "text")] : []),
      ...(pictures > 0 ? [plural(pictures, "picture")] : []),
    ],
    `Blank ${unit}`,
  )
}

function outlineFrom(
  source: doom.Doom,
  words: FileWords,
  answer: DeckAnswer | undefined,
  secrets: doom.Secrets,
): readonly string[] {
  const slides = doom.slidesOf(source)
  const offered = (answer?.slideOutline ?? []).map((line) => line.trim())
  const fits =
    offered.length === slides.length &&
    offered.every(
      (line) => line !== "" && !line.includes("\n") && [...line].length <= outlineLength && !doom.leaks(line, secrets),
    )
  return fits ? offered : slides.map((slide) => slideMakeup(source, slide, words))
}

const making = new Map<string, Promise<void>>()

async function oneAtATime<T>(account: string, work: () => Promise<T>): Promise<T> {
  const before = making.get(account) ?? Promise.resolve()
  const mine = before.then(work)
  const done = mine.then(
    () => undefined,
    () => undefined,
  )
  making.set(account, done)
  try {
    return await mine
  } finally {
    if (making.get(account) === done) making.delete(account)
  }
}

const longStretch = 100

let thread: Promise<unknown> = Promise.resolve()

function rested<T>(steps: Generator<unknown, T>, cpu: () => number): Promise<IteratorResult<unknown, T>> {
  const mine = thread.then(async () => {
    const since = cpu()
    const step = steps.next()
    const worked = cpu() - since
    if (worked >= longStretch) await new Promise((resolve) => setTimeout(resolve, worked))
    else {
      await turn()
      await turn()
    }
    return step
  })
  thread = mine.catch(() => undefined)
  return mine
}

async function stepped<T>(steps: Generator<unknown, T>, cpu: () => number): Promise<T> {
  for (;;) {
    const step = await rested(steps, cpu)
    if (step.done === true) return step.value
    if (step.value instanceof Promise) await step.value
  }
}

async function askedWithin(
  host: RedactionHost,
  model: NonNullable<RedactionHost["model"]>,
  account: string,
  source: doom.Redactable,
  words: FileWords,
  options: RedactionOptions,
): Promise<Asked | Exclude<RedactionRefusal, "limit">> {
  const asks = asksOf(source, words)
  const room = await roomToAsk(host.db, model, account, host.now(), heldOf(asks), options.once)
  if (!room.ok) return { refusal: "allowance", resets: room.resets }
  const asked = await askModel(model, asks, host.timeBox ?? redactionTimeBox)
  await chargeAsked(host.db, model, account, host.now(), asked.spent)
  return asked
}

type RedactionRefusal = "limit" | { readonly refusal: "allowance"; readonly resets: string }

export async function redactTemplate(
  host: RedactionHost,
  account: string,
  source: doom.Doom,
  options: RedactionOptions,
): Promise<TemplateRedaction | RedactionRefusal> {
  if (!(await admitCaller(host.db, account, "template", host.now())).ok) return "limit"
  return oneAtATime(account, () => redacted(host, account, source, options))
}

async function redacted(
  host: RedactionHost,
  account: string,
  source: doom.Doom,
  options: RedactionOptions,
): Promise<TemplateRedaction | RedactionRefusal> {
  const draw = host.draw ?? cryptoDraw
  const cpu = host.cpu ?? threadMs
  const rebuilt = await budgeted(
    () => stepped(rebuiltBlockSteps(source, draw, printsOf(account)), cpu),
    rebuildLimits,
    cpu,
  )
  const redactable = doom.redactable(rebuilt)
  const words = fileWords[doom.deckProduct(source)]
  const asked =
    host.model === undefined ? undefined : await askedWithin(host, host.model, account, redactable, words, options)
  if (asked !== undefined && "refusal" in asked) return asked
  const { theme, size, values } = doom.deckOf(rebuilt)
  const redacted = await stepped(
    doom.redactDeckSteps(rebuilt, asked?.placeholders ?? doom.noPlaceholders, {
      keepImages: options.keepImages,
      measure: host.measure ?? doom.measureWith({}),
      rules: problemRules,
      once: options.once,
      author: options.author,
      vocabulary: placeholderWords,
      draw,
      variables: new Set(Object.keys(variablesOf(theme, size, values))),
      fonts: { served: (family) => resolveFont(family) !== undefined, fallback: newDeckTheme.fonts },
    }),
    cpu,
  )
  return {
    doom: redacted.doom,
    writes: redacted.writes,
    name: doom.deckName(redacted.doom),
    description: "",
    tags: tagsFrom(asked?.deck, redacted.secrets),
    slideOutline: outlineFrom(source, words, asked?.deck, redacted.secrets),
    placeholders: redacted.texts.offered > 0 ? "model" : "fallback",
  }
}

export function templateRedactor(served: {
  readonly db: Sql
  readonly now: () => number
  readonly fonts: Fonts
  readonly aira: AiraSettings | undefined
  readonly mint: () => string
  readonly draw?: doom.Draw | undefined
  readonly cpu?: (() => number) | undefined
}): RedactTemplate {
  const { aira } = served
  const model =
    aira?.on === true && aira.key !== undefined && aira.json !== undefined
      ? { ask: aira.json, key: aira.key, ...(aira.limits === undefined ? {} : { limits: aira.limits }) }
      : undefined
  return async (source, keepImages, email) => {
    const measured = await servedFontMetrics(served.fonts).measure([source], measureBudget, undefined, [
      placeholderChars,
    ])
    return redactTemplate(
      {
        db: served.db,
        now: served.now,
        model,
        ...(served.draw === undefined ? {} : { draw: served.draw }),
        ...(served.cpu === undefined ? {} : { cpu: served.cpu }),
        ...(typeof measured === "string" ? {} : { measure: measured.measure }),
      },
      email,
      source,
      { keepImages, once: served.mint(), author: redactionAuthor },
    )
  }
}
