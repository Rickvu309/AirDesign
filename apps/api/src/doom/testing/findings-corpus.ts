import { storedPicture } from "@airdesign/catalog"
import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { callTool, type DeckHost, type Session } from "@airdesign/agent"
import { memoryDecks } from "@airdesign/agent/testing/evals"
import * as doom from "@airdesign/doom"
import { productFormats, styles } from "@airdesign/taste"
import ts from "typescript-api"
import { parse } from "yaml"

import { fontShelf, shelfFolder } from "../../../../../tooling/pdf/font-shelf.mjs"
import { servedFontMetrics } from "../../platform/font-metrics.js"
import { FontSource } from "../../platform/font-source.js"

const root = path.resolve(import.meta.dirname, "../../../../..")
export const corpusFolder = path.join(import.meta.dirname, "../findings-corpus")

export function findingKinds(): readonly string[] {
  const file = path.join(root, "packages/agent/src/problem-words.ts")
  const program = ts.createProgram([file], {
    noEmit: true,
    strict: true,
    skipLibCheck: true,
    types: [],
    resolveJsonModule: true,
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    paths: { "@airdesign/*": [path.join(root, "packages/*/src/index.ts")] },
  })
  const checker = program.getTypeChecker()
  const source = program.getSourceFile(file)!
  const words = checker.getSymbolAtLocation(source)!
  const finding = checker.getExportsOfModule(words).find(({ name }) => name === "Finding")
  if (finding === undefined) throw new Error("problem-words.ts no longer exports the Finding type")
  const union = checker.getDeclaredTypeOfSymbol(finding)
  const kinds = (union.isUnion() ? union.types : [union]).flatMap((member) => {
    const field = checker.getPropertyOfType(member, "code")
    if (field === undefined) throw new Error(`a finding has no code: ${checker.typeToString(member)}`)
    const code = checker.getTypeOfSymbolAtLocation(field, source)
    return (code.isUnion() ? code.types : [code]).map((each: ts.Type) => {
      if (!each.isStringLiteral()) throw new Error(`a finding code is not a word: ${checker.typeToString(each)}`)
      return each.value
    })
  })
  return [...new Set(kinds)].sort()
}

export type Slide = {
  readonly name: string
  readonly page?: string
  readonly script: string
  readonly then?: string
  readonly finds?: readonly string[]
}

export function corpus(): readonly (Slide & { readonly file: string })[] {
  return readdirSync(corpusFolder)
    .filter((file) => file.endsWith(".yml"))
    .sort()
    .flatMap((file) =>
      (parse(readFileSync(path.join(corpusFolder, file), "utf8")) as Slide[]).map((slide) => ({ ...slide, file })),
    )
}

export const prelude = `const v = variables({})
const left = v["layout.margin.side"]
const width = v["layout.region.body.w"]
const lineH = (style) => Math.ceil(v[\`text.\${style}\`].fontSize * v[\`text.\${style}\`].lineHeight)
const across = (y, h) => ({ x: left, y, w: width, h })
const mid = (h) => Math.round(v["layout.region.body.y"] + (v["layout.region.body.h"] - h) / 2)
const first = get().slides[0]
let made = 0
const slide = () => (made++ === 0 ? first : insert({ kind: "slide" }))
const text = (s, textStyle, words, box, more = {}) => insert({ parent: s, kind: "text", textStyle, text: words, box, ...more })
const title = (s, words) => text(s, "title", words, across(v["layout.region.title.y"], lineH("title") * 2))
const source = (s, words = "Source: FY26 segment report") => text(s, "caption", words, across(v["layout.region.source.y"], lineH("caption")))
const block = (s, name, props = {}, at = {}) => insert({ kind: "block", block: name, parent: s, box: { x: left, y: v["layout.region.body.y"], ...at }, ...props })
const fill = (s, box, color = "accent1") => insert({ parent: s, kind: "shape", fill: color, box })
const layer = (name) => get().layers.split("\\n").find((line) => line.includes(\`name="\${name}"\`)).trim().split(" ")[0]
const sharpPhoto = "${"a".repeat(64)}"
const smallPhoto = "${"b".repeat(64)}"
`

const fonts = new FontSource(fontShelf(shelfFolder), async (url) => {
  throw new Error(`Missing offline font ${String(url)}`)
})
const metrics = servedFontMetrics(fonts)

const pictures: Readonly<Record<string, { readonly width: number; readonly height: number }>> = {
  ["a".repeat(64)]: { width: 2400, height: 1800 },
  ["b".repeat(64)]: { width: 240, height: 180 },
}

const images: NonNullable<DeckHost["images"]> = async (_deck, names) =>
  new Map(
    names.map((name) => {
      const size = pictures[name]
      return [
        name,
        size === undefined
          ? { ok: false as const, refusal: "absent" as const }
          : { ok: true as const, asset: storedPicture(name), ...size },
      ]
    }),
  )

export const themeOf = (id: string) => {
  const style = styles.find((each) => each.id === id)
  if (style === undefined) throw new Error(`no style ${id}`)
  return style.theme
}

const pageSize = (page: string) => {
  const format = productFormats.page.find(({ name }) => name === page)
  if (format === undefined) throw new Error(`no page format ${page}`)
  return format.size
}

type Answer = {
  readonly ok: boolean
  readonly note?: string
  readonly problems?: readonly Said[]
  readonly result?: {
    readonly clean: boolean
    readonly findings: readonly Said[]
    readonly advisories?: readonly Said[]
    readonly more?: Record<string, number>
  }
}

export type Said = { readonly code: string; readonly note: string; readonly node?: string }

export type Heard =
  | { readonly refused: string }
  | {
      readonly clean: boolean
      readonly kinds: readonly string[]
      readonly said: readonly string[]
      readonly found: readonly Said[]
      readonly hidden: readonly string[]
    }

export type Reader = ((script: string) => Promise<Heard>) & { readonly copy: () => Reader }

let copies = 0

export function corpusHost(style: string, decks: ReadonlyMap<string, doom.Doom> = new Map(), page?: string) {
  const sized = page === undefined ? {} : { size: pageSize(page) }
  const memory = memoryDecks(
    () => doom.doomFromTree({ theme: themeOf(style), ...sized, slides: [{ children: [] }] }).doom,
    new Map(decks),
  )
  const host: DeckHost = {
    ...memory,
    images,
    measure: (folds, layers, extra, scope) => metrics.measure(folds, Number.POSITIVE_INFINITY, layers, extra, scope),
  }
  return { memory, host }
}

function opener(style: string, decks: ReadonlyMap<string, doom.Doom>, once: () => string, page?: string) {
  const { memory, host } = corpusHost(style, decks, page)
  let calls = 0
  const session: Session = { agent: "corpus", mint: () => `c${String(calls)}` }
  const run = async (said: string, deck?: string) => {
    calls += 1
    session.once = once()
    const { fields } = await callTool(
      "airdesign_execute",
      { script: said, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return fields as Answer & { readonly deck?: string }
  }
  return { run, fold: () => [...memory.decks.values()][0]! }
}

function readerOn(style: string, open: ReturnType<typeof opener>, deck: string): Reader {
  const read = async (script: string): Promise<Heard> => {
    const answer = await open.run(`${script}\n;findings()`, deck)
    if (!answer.ok || answer.result === undefined) return { refused: answer.note ?? JSON.stringify(answer) }
    const found = [
      ...new Map(
        [...(answer.problems ?? []), ...answer.result.findings, ...(answer.result.advisories ?? [])].map((each) => [
          `${each.code} ${each.node ?? ""} ${each.note}`,
          each,
        ]),
      ).values(),
    ]
    return {
      clean: answer.result.clean,
      kinds: [...new Set([...found.map(({ code }) => code), ...Object.keys(answer.result.more ?? {})])].sort(),
      said: [...new Set(found.map(({ code, note }) => `${code}: ${note}`))],
      found,
      hidden: Object.keys(answer.result.more ?? {}),
    }
  }
  const copy = () =>
    readerOn(
      style,
      opener(style, new Map([[deck, open.fold()]]), () => `copy${String((copies += 1))}`),
      deck,
    )
  return Object.assign(read, { copy })
}

export async function corpusDeck(style = "consulting", page?: string): Promise<Reader> {
  let calls = 0
  const open = opener(style, new Map(), () => `corpus${String((calls += 1))}`, page)
  const { deck } = await open.run(`createDeck({ style: "${style}" })`)
  return readerOn(style, open, deck!)
}

export async function slideFindings(
  script: string,
  style = "consulting",
  then?: string,
  page?: string,
): Promise<Heard> {
  const read = await corpusDeck(style, page)
  const placed = await read(`${prelude}\n${script}`)
  if (then === undefined || "refused" in placed) return placed
  return read(`${prelude}\n${then}`)
}
