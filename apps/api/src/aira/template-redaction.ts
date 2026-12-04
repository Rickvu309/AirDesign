import * as doom from "@airdesign/doom"
import { problemRules } from "@airdesign/taste"

import { admitCaller } from "../account/caller-log.js"
import type { Sql } from "../platform/pool.js"
import type { JsonAsk } from "./anthropic-transport.js"

export const redactionModel = "claude-haiku-5-5"
export const redactionTimeBox = 4_500

const chunkChars = 3_000
const tagLimit = 5
const outlineLength = 60

export type RedactionHost = {
  readonly db: Sql
  readonly now: () => number
  readonly model: { readonly ask: JsonAsk; readonly key: string } | undefined
  readonly measure?: doom.Measure
  readonly timeBox?: number
}

export type RedactionOptions = {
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

const contentRules = [
  "You turn a person's slide deck into a reusable template. Replace every piece of content with a realistic placeholder of the same kind, so the template looks finished but keeps nothing from the original.",
  "Each text arrives as paragraphs of parts, where a part is one style run. Return the same paragraphs and parts in the same order. A part must be no longer than the part it replaces, and close to its length. Keep a part's leading and trailing spaces.",
  "Replace every name of a person, company, product, place, project or client, every email and web address, and every number. A number keeps its digit count and format but changes its digits: $18.4M can become $26.1M, and 214% can become 137%.",
  "A part with no letters or digits stays exactly as it is. Keep each text's language. Generic headings such as Agenda or Team may stay.",
  "Give each layer or slide a short generic name for its role, such as Revenue chart or Client logo.",
  "List in sensitive every name, term and number from the original that must never appear in the template.",
].join("\n")

const deckRules = [
  "You name a slide template made from a person's deck, without any name, term or number from the original.",
  "Give a short generic template name, up to five lowercase tags someone would search for, and each slide's job in two to five words, one entry per slide in order.",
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

async function askModel(
  model: NonNullable<RedactionHost["model"]>,
  source: doom.Redactable,
  timeBox: number,
): Promise<Asked> {
  const signal = AbortSignal.timeout(timeBox)
  const chunks = chunksOf(source)
  const ask = (system: string, user: unknown, schema: Readonly<Record<string, unknown>>) =>
    model.ask(
      { model: redactionModel, max_tokens: 8_000, system, user: JSON.stringify(user), schema },
      model.key,
      signal,
    )
  const [deck, ...answers] = await Promise.allSettled([
    ask(deckRules, { name: source.deck, slides: source.slides }, deckSchema),
    ...chunks.map((chunk) =>
      ask(
        contentRules,
        {
          texts: chunk.texts.map(({ node, paragraphs }) => ({ id: node, paragraphs })),
          names: chunk.names.map(({ node, kind, name }) => ({ id: node, kind, name })),
        },
        chunkSchema,
      ),
    ),
  ])
  const read = answers.flatMap((answer, at) =>
    answer.status === "fulfilled" ? [readChunk(answer.value, chunks[at]!)] : [],
  )
  const deckAnswer = deck.status === "fulfilled" ? readDeck(deck.value) : undefined
  return {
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

function listed(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? "Blank slide"
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)!}`
}

function slideMakeup(source: doom.Doom, slide: doom.Node): string {
  const layers = [slide, ...doom.descendantsOf(source, slide.id)]
  const pictured = (node: doom.Node) =>
    doom.propOf(node, "role") === "picture" ||
    (doom.propOf(node, "fills") ?? []).some((paint) => paint.kind === "image")
  const titled = layers.some((node) => doom.propOf(node, "role") === "title")
  const texts = layers.filter(
    (node) => doom.propOf(node, "text") !== undefined && doom.propOf(node, "role") !== "title",
  ).length
  const pictures = layers.filter(pictured).length
  return listed([
    ...(titled ? ["Title"] : []),
    ...(texts > 0 ? [plural(texts, "text")] : []),
    ...(pictures > 0 ? [plural(pictures, "picture")] : []),
  ])
}

function outlineFrom(source: doom.Doom, answer: DeckAnswer | undefined, secrets: doom.Secrets): readonly string[] {
  const slides = doom.slidesOf(source)
  const offered = (answer?.slideOutline ?? []).map((line) => line.trim())
  const fits =
    offered.length === slides.length &&
    offered.every(
      (line) => line !== "" && !line.includes("\n") && [...line].length <= outlineLength && !doom.leaks(line, secrets),
    )
  return fits ? offered : slides.map((slide) => slideMakeup(source, slide))
}

async function admitted(host: RedactionHost, account: string): Promise<boolean> {
  if (host.model === undefined) return false
  return (await admitCaller(host.db, account, "template", host.now())).ok
}

export async function redactTemplate(
  host: RedactionHost,
  account: string,
  source: doom.Doom,
  options: RedactionOptions,
): Promise<TemplateRedaction> {
  const redactable = doom.redactable(source)
  const asked =
    host.model !== undefined && (await admitted(host, account))
      ? await askModel(host.model, redactable, host.timeBox ?? redactionTimeBox)
      : undefined
  const redacted = doom.redactDeck(source, asked?.placeholders ?? doom.noPlaceholders, {
    keepImages: options.keepImages,
    measure: host.measure ?? doom.measureWith({}),
    rules: problemRules,
    once: options.once,
    author: options.author,
  })
  return {
    doom: redacted.doom,
    writes: redacted.writes,
    name: doom.deckName(redacted.doom),
    description: "",
    tags: tagsFrom(asked?.deck, redacted.secrets),
    slideOutline: outlineFrom(source, asked?.deck, redacted.secrets),
    placeholders: redacted.texts.offered > 0 ? "model" : "fallback",
  }
}
