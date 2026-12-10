import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { parseArgs } from "node:util"
import type { Recorded } from "./replay-record.ts"

export type ReplayedCall = {
  readonly at: number
  readonly tool: string
  readonly ok: boolean
  readonly text: string
  readonly bytes: number
}

export type Finding = { readonly code: string; readonly node?: string; readonly note: string }

export type Replayed = {
  readonly name: string
  readonly calls: readonly ReplayedCall[]
  readonly findings?: readonly Finding[]
  readonly more?: Readonly<Record<string, number>>
  readonly pictures?: readonly string[]
  readonly error?: string
}

export const replayedFile = "replayed.jsonl"

type Fields = Record<string, unknown>
type Answer = { readonly ok: boolean; readonly fields: Fields }
type Session = { agent: string; mint: () => string; once?: string }
type Host = Record<string, unknown> & { readonly decks: Map<string, unknown> }
type Shot = string | { readonly failure: string; readonly note?: string }

type App = {
  readonly callTool: (name: string, input: unknown, session: Session, host: Host) => Promise<Answer>
  readonly memoryDecks: (start: () => unknown) => Host
  readonly shortHash: (text: string) => string
  readonly bytesOf: (text: string) => number
  readonly start: (style: string | undefined) => unknown
  readonly measure: (folds: unknown, layers: unknown, extra: unknown, scope: unknown) => unknown
  readonly slidesOf: (fold: unknown) => readonly string[]
  readonly paint: (key: string, fold: unknown, slide: string) => Promise<Shot>
  readonly close: () => Promise<void>
}

const load = async (root: string): Promise<App> => {
  const at = (file: string) => path.join(root, file)
  const agent = await import(at("packages/agent/src/index.ts"))
  const evals = await import(at("packages/agent/src/testing/evals.ts"))
  const once = await import(at("packages/agent/src/once-ids.ts"))
  const doom = await import(at("packages/doom/src/index.ts"))
  const taste = await import(at("packages/taste/src/index.ts"))
  const fontsPackage = await import(at("packages/fonts/src/index.ts"))
  const shelf = await import(at("tooling/pdf/font-shelf.mjs"))
  const metricsModule = await import(at("apps/api/src/platform/font-metrics.ts"))
  const sourceModule = await import(at("apps/api/src/platform/font-source.ts"))
  const startModule = await import(at("apps/api/src/doom/doom-start.ts"))
  const pictures = await import(at("apps/api/src/picture/server-pictures.ts"))
  await fontsPackage.loadFontLayout()
  const fonts = new sourceModule.FontSource(shelf.fontShelf(shelf.shelfFolder), async (url: unknown) => {
    throw new Error(`Missing offline font ${String(url)}`)
  })
  const metrics = metricsModule.servedFontMetrics(fonts)
  const painter = new pictures.ServerPictures()
  return {
    callTool: agent.callTool,
    memoryDecks: evals.memoryDecks,
    shortHash: once.shortHash,
    bytesOf: doom.bytesOf,
    start: (style) => {
      const theme = (taste.styles as { id: string; theme: unknown }[]).find((each) => each.id === style)?.theme
      const started = doom.applyEdit(doom.emptyDoom, {
        ...startModule.startEdit(theme === undefined ? {} : { theme }),
        rev: doom.rev(1),
      })
      if (doom.isRefusal(started)) throw new Error("the start deck was refused")
      return started
    },
    measure: (folds, layers, extra, scope) => metrics.measure(folds, Number.POSITIVE_INFINITY, layers, extra, scope),
    slidesOf: (fold) => (doom.slidesOf(fold) as { id: string }[]).map(({ id }) => id),
    paint: (key, fold, slide) =>
      painter.paint({ account: "replay", key, fold, slide, sources: { fonts, asset: async () => undefined } }),
    close: () => painter.close(),
  }
}

const startIdPattern = /\b(?:s|n):\d+\b/g

const prefixPattern = /\bm[0-9a-z]{11}(?=:)/g

const replayOne = async (app: App, recorded: Recorded, pictureDir: string): Promise<Replayed> => {
  const style = recorded.calls.find((call) => call.style !== undefined)?.style
  const started = app.start(style)
  const decks = app.memoryDecks(() => started)
  const host: Host = {
    ...decks,
    images: async (_deck: unknown, names: readonly string[]) =>
      new Map(names.map((name) => [name, { ok: false as const, refusal: "absent" as const }])),
    measure: app.measure,
    screenshots: async (_deck: unknown, _fold: unknown, slides: readonly string[]) =>
      new Map(slides.map((slide) => [slide, "/9j/4AAQSkZJRg=="])),
  }
  const session: Session = { agent: "replay", mint: () => "replay-mint" }
  const ids = new Map<string, string>()
  const prefixes = new Map<string, string>()
  const deckIds = new Map<string, string>()
  const runIds = new Map<string, string>()
  const minted: { at: number; prefix: string; used: boolean }[] = []
  const mapIds = (text: string, at: number) =>
    text
      .replace(startIdPattern, (whole) => ids.get(whole) ?? whole)
      .replace(prefixPattern, (prefix) => {
        if (!prefixes.has(prefix)) {
          const seen = recorded.firstSeen[prefix] ?? at
          const owner = minted.filter((each) => !each.used && each.at <= seen).at(-1)
          if (owner !== undefined) {
            owner.used = true
            prefixes.set(prefix, owner.prefix)
          }
        }
        return prefixes.get(prefix) ?? prefix
      })
  const calls: ReplayedCall[] = []
  let deck: string | undefined
  let recordedRev = 0
  let replayedRev = 0
  for (const [at, call] of recorded.calls.entries()) {
    if (call.tool === "send_feedback") continue
    const once = `replay-${String(at)}`
    session.once = once
    const input: Fields = { ...call.input }
    if (typeof input["script"] === "string") input["script"] = mapIds(input["script"], at)
    if (typeof input["deck"] === "string") input["deck"] = deckIds.get(input["deck"]) ?? input["deck"]
    if (typeof input["runId"] === "string") input["runId"] = runIds.get(input["runId"]) ?? input["runId"]
    let answer: Answer
    try {
      answer = await app.callTool(`airdesign_${call.tool}`, input, session, host)
    } catch (thrown) {
      const text = `threw: ${String(thrown).split("\n")[0]}`
      calls.push({ at, tool: call.tool, ok: false, text, bytes: app.bytesOf(text) })
      continue
    }
    const fields = answer.fields
    const text = JSON.stringify(fields)
    calls.push({ at, tool: call.tool, ok: fields["ok"] === true, text, bytes: app.bytesOf(text) })
    if (call.tool !== "execute") continue
    const rev = typeof fields["rev"] === "number" ? fields["rev"] : replayedRev
    if (call.ok && fields["ok"] === true && (call.rev ?? 0) > recordedRev && rev > replayedRev)
      minted.push({ at, prefix: `m${app.shortHash(once)}`, used: false })
    if (call.ok && call.rev !== undefined) recordedRev = call.rev
    if (fields["ok"] === true) replayedRev = rev
    if (typeof fields["deck"] === "string") {
      if (call.deck !== undefined && !deckIds.has(call.deck)) deckIds.set(call.deck, fields["deck"])
      deck = fields["deck"]
    }
    if (typeof fields["runId"] === "string" && call.runId !== undefined) runIds.set(call.runId, fields["runId"])
    const replayedSlides = fields["slides"]
    if (call.slides !== undefined && Array.isArray(replayedSlides))
      call.slides.forEach((id, index) => {
        const to = replayedSlides[index]
        if (typeof to === "string" && !ids.has(id)) ids.set(id, to)
      })
  }
  if (deck === undefined) return { name: recorded.name, calls }
  session.once = "replay-findings"
  const read = await app.callTool("airdesign_execute", { deck, script: "findings()" }, session, host)
  const result = read.fields["result"] as { findings?: Finding[]; more?: Record<string, number> } | undefined
  const fold = decks.decks.get(deck)
  const pictures: string[] = []
  if (fold !== undefined) {
    mkdirSync(pictureDir, { recursive: true })
    for (const [index, slide] of app.slidesOf(fold).entries()) {
      const shot = await app.paint(`${recorded.name}:${slide}`, fold, slide)
      const file = path.join(pictureDir, `${String(index + 1).padStart(2, "0")}.jpg`)
      if (typeof shot === "string") writeFileSync(file, Buffer.from(shot, "base64"))
      else writeFileSync(`${file}.txt`, `${shot.failure}${shot.note === undefined ? "" : `: ${shot.note}`}\n`)
      pictures.push(typeof shot === "string" ? file : `${file}.txt`)
    }
  }
  return {
    name: recorded.name,
    calls,
    findings: (result?.findings ?? []).map(({ code, node, note }) => ({
      code,
      ...(node === undefined ? {} : { node }),
      note,
    })),
    more: result?.more ?? {},
    pictures,
  }
}

const main = async () => {
  const { values } = parseArgs({
    options: { root: { type: "string" }, recorded: { type: "string" }, out: { type: "string" } },
  })
  if (values.root === undefined || values.recorded === undefined || values.out === undefined)
    throw new Error("replay-worker needs --root <checkout> --recorded <file> --out <folder>")
  const all = JSON.parse(readFileSync(values.recorded, "utf8")) as Recorded[]
  const guard = (await import(path.join(import.meta.dirname, "..", "..", "vitest", "no-network.mjs"))) as {
    readonly guardNetwork: (options: { readonly reached: string[] }) => void
  }
  const reached: string[] = []
  guard.guardNetwork({ reached })
  const app = await load(path.resolve(values.root))
  const out = path.resolve(values.out)
  mkdirSync(out, { recursive: true })
  writeFileSync(path.join(out, replayedFile), "")
  try {
    for (const [index, recorded] of all.entries()) {
      const pictureDir = path.join(out, "pictures", String(index).padStart(5, "0"))
      let replayed: Replayed
      try {
        replayed = await replayOne(app, recorded, pictureDir)
      } catch (thrown) {
        replayed = { name: recorded.name, calls: [], error: String(thrown).split("\n")[0] ?? "" }
      }
      appendFileSync(path.join(out, replayedFile), `${JSON.stringify(replayed)}\n`)
    }
  } finally {
    await app.close()
  }
  if (reached.length > 0) throw new Error(`the replay reached past loopback: ${[...new Set(reached)].join("; ")}`)
}

if (process.argv[1] === import.meta.filename) await main()
