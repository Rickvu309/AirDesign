import { createCanvas, loadImage } from "@napi-rs/canvas"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { formatHeaders } from "../../../../packages/catalog/src/deck-format.ts"
import { fontShelf, shelfFolder } from "../../../pdf/font-shelf.mjs"
import type { RunRecord } from "../../src/attempt.ts"
import { frame, pictureName } from "../../src/judge.ts"
import { medianOf, rankSum } from "../../src/stats.ts"
import { readPlan, readRecords } from "../../src/trial.ts"
import { callTool, type Session, type ToolAnswer } from "../three-slides/deck.ts"

export type Brief = {
  readonly id: string
  readonly prompt: string
  readonly audience: string
  readonly start?: () => StartFold
}

type StartFold = {
  readonly nodes: ReadonlyMap<string, unknown>
  readonly children: ReadonlyMap<string, readonly string[]>
}

export type Score = { readonly telemetry: Readonly<Record<string, number>> } & Readonly<Record<string, unknown>>

export type Arm = { readonly name: string; readonly scores: readonly Score[] }

type Measure = (folds: unknown, layers?: unknown, texts?: unknown, scope?: unknown) => Promise<unknown>

export type Scorer = {
  readonly deckBriefs: readonly Brief[]
  readonly benchDeck: (fold: unknown, options: { readonly brief?: Brief; readonly measure: Measure }) => Promise<Score>
  readonly measure: Measure
  readonly armReport: (baseline: Arm, candidate: Arm) => string
  readonly readFold: (raw: unknown) => unknown
  readonly slidesOf: (fold: unknown) => readonly { readonly id: string }[]
  readonly propOf: (node: unknown, key: string) => unknown
  readonly textToMarkdown: (text: unknown) => string
}

export type Ask = (name: string, args: Record<string, unknown>) => Promise<ToolAnswer>

export type DeckHead = { readonly deck: string; readonly rev: number }

const repo = path.resolve(import.meta.dirname, "..", "..", "..", "..")

export const scoreFile = "bench.json"
export const foldFile = "fold.json"
export const startFile = "start.json"
export const slideFile = (at: number): string => `slide-${String(at + 1).padStart(2, "0")}.jpg`
export const shotsPerCall = 4

export const briefText = (brief: Brief): string => `${brief.prompt} Audience: ${brief.audience}.`

export const loadScorer = async (root = repo): Promise<Scorer> => {
  const agent = path.join(root, "packages", "agent", "dist", "testing", "evals.js")
  const doom = path.join(root, "packages", "doom", "dist", "index.js")
  const source = path.join(root, "apps", "api", "dist", "platform", "font-source.js")
  const metrics = path.join(root, "apps", "api", "dist", "platform", "font-metrics.js")
  const built = [agent, doom, source, metrics]
  if (!built.every((file) => existsSync(file)))
    throw new Error(`the deck bench is not built in ${root}; run pnpm --filter "@airdesign/api..." build there first`)
  const [evals, model, { FontSource }, { servedFontMetrics }] = (await Promise.all(
    built.map((file) => import(pathToFileURL(file).href)),
  )) as [
    Pick<Scorer, "deckBriefs" | "benchDeck" | "armReport">,
    Pick<Scorer, "readFold" | "slidesOf" | "propOf" | "textToMarkdown">,
    { readonly FontSource: new (shelf: ReturnType<typeof fontShelf>) => object },
    {
      readonly servedFontMetrics: (fonts: object) => {
        readonly measure: (folds: unknown, budget: number, ...rest: readonly unknown[]) => Promise<unknown>
      }
    },
  ]
  const fonts = servedFontMetrics(new FontSource(fontShelf(shelfFolder)))
  return {
    deckBriefs: evals.deckBriefs,
    benchDeck: evals.benchDeck,
    armReport: evals.armReport,
    measure: (folds, layers, texts, scope) => fonts.measure(folds, Number.POSITIVE_INFINITY, layers, texts, scope),
    readFold: model.readFold,
    slidesOf: model.slidesOf,
    propOf: model.propOf,
    textToMarkdown: model.textToMarkdown,
  }
}

export const briefOf = (scorer: Scorer, id: string): Brief => {
  const brief = scorer.deckBriefs.find((each) => each.id === id)
  if (brief === undefined) throw new Error(`the deck bench has no brief "${id}"`)
  return brief
}

export const pickDeck = (decks: readonly DeckHead[], start: string | undefined): string | undefined => {
  const made = decks.filter((each) => each.deck !== start)
  return (made.length > 0 ? made : decks).reduce<DeckHead | undefined>(
    (best, each) => (best === undefined || each.rev > best.rev ? each : best),
    undefined,
  )?.deck
}

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export const startScript = (scorer: Scorer, fold: StartFold, blank: string): string =>
  [
    "let s",
    ...scorer.slidesOf(fold).flatMap(({ id }) => [
      `s = insert({ kind: "slide" })`,
      ...(fold.children.get(id) ?? []).map((child) => {
        const node = fold.nodes.get(child)
        const { x, y, w, h } = scorer.propOf(node, "box") as Box
        const title = scorer.propOf(node, "role") === "title"
        const text = scorer.textToMarkdown(scorer.propOf(node, "text"))
        return `insert({ parent: s, kind: "text", textStyle: ${JSON.stringify(title ? "title" : "body")}, text: ${JSON.stringify(text)}, box: ${JSON.stringify({ x, y, w, h })} })`
      }),
    ]),
    `remove({ target: ${JSON.stringify(blank)} })`,
  ].join("\n")

export const shotScripts = (slides: readonly string[]): string[] =>
  Array.from({ length: Math.ceil(slides.length / shotsPerCall) }, (_, at) =>
    [
      ...slides
        .slice(at * shotsPerCall, (at + 1) * shotsPerCall)
        .map((slide) => `screenshot({ target: ${JSON.stringify(slide)} })`),
      "null",
    ].join("\n"),
  )

export const takeShots = async (ask: Ask, deck: string, slides: readonly string[]): Promise<Buffer[]> => {
  const shots: Buffer[] = []
  for (const script of shotScripts(slides)) {
    const answer = await ask("airdesign_execute", { deck, script })
    for (const part of answer.content ?? [])
      if (part.type === "image" && typeof part.data === "string") shots.push(Buffer.from(part.data, "base64"))
  }
  return shots
}

export const sheetGrid = (
  count: number,
  cell: { readonly width: number; readonly height: number },
  gap: number,
): { readonly columns: number; readonly rows: number } => {
  let best = { columns: 1, rows: count, scale: 0 }
  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns)
    const scale = Math.min(
      frame.inner.width / (columns * cell.width + (columns + 1) * gap),
      frame.inner.height / (rows * cell.height + (rows + 1) * gap),
    )
    if (scale > best.scale) best = { columns, rows, scale }
  }
  return { columns: best.columns, rows: best.rows }
}

export const contactSheet = async (shots: readonly Buffer[]): Promise<Buffer> => {
  const images = await Promise.all(shots.map((shot) => loadImage(shot)))
  const cell = { width: images[0]!.width, height: images[0]!.height }
  const gap = Math.round(cell.width / 40)
  const { columns, rows } = sheetGrid(images.length, cell, gap)
  const canvas = createCanvas(columns * cell.width + (columns + 1) * gap, rows * cell.height + (rows + 1) * gap)
  const context = canvas.getContext("2d")
  context.fillStyle = frame.ground
  context.fillRect(0, 0, canvas.width, canvas.height)
  images.forEach((image, at) =>
    context.drawImage(
      image,
      gap + (at % columns) * (cell.width + gap),
      gap + Math.floor(at / columns) * (cell.height + gap),
      cell.width,
      cell.height,
    ),
  )
  return canvas.toBuffer("image/jpeg", 90)
}

const openFold = async ({ origin, cookie }: Session, deck: string): Promise<unknown> => {
  const response = await fetch(`${origin}/doom/open`, {
    method: "POST",
    headers: { ...formatHeaders, cookie, "content-type": "application/json" },
    body: JSON.stringify({ deck }),
  })
  const body = (await response.json()) as { ok?: boolean; fold?: unknown }
  if (body.ok !== true) throw new Error(`opening deck ${deck} answered ${response.status}: ${JSON.stringify(body)}`)
  return body.fold
}

const need = (name: string): string => {
  const value = process.env[name]
  if (value === undefined || value === "") throw new Error(`${name} is not set; run this task through pnpm trial`)
  return value
}

const runFolder = () => path.join(need("TRIAL_WORKSPACE"), "..")

const readSession = (run: string) => JSON.parse(readFileSync(path.join(run, "session.json"), "utf8")) as Session

const asker = (session: Session): Ask => {
  let id = 0
  return (name, args) => callTool(session, name, args, (id += 1))
}

const start = async (): Promise<void> => {
  const scorer = await loadScorer()
  const brief = briefOf(scorer, need("TRIAL_BRIEF"))
  const written = readFileSync(path.join(import.meta.dirname, "briefs", `${brief.id}.md`), "utf8").trim()
  if (written !== briefText(brief))
    throw new Error(`briefs/${brief.id}.md no longer matches the deck bench's brief; write it as:\n${briefText(brief)}`)
  if (brief.start === undefined) return
  const run = runFolder()
  const ask = asker(readSession(run))
  const made = (await ask("airdesign_execute", { script: "createDeck()" })).structuredContent ?? {}
  const deck = String(made["deck"])
  const blank = String((made["slides"] as readonly string[])[0])
  await ask("airdesign_execute", { deck, script: startScript(scorer, brief.start(), blank) })
  writeFileSync(path.join(run, startFile), `${JSON.stringify({ deck })}\n`)
  console.log(`started deck ${deck} for ${brief.id}`)
}

const score = async (): Promise<void> => {
  const scorer = await loadScorer()
  const brief = briefOf(scorer, need("TRIAL_BRIEF"))
  const run = runFolder()
  const session = readSession(run)
  const ask = asker(session)
  const decks = ((await ask("airdesign_get_app_state", {})).structuredContent?.["decks"] ?? []) as DeckHead[]
  const started = path.join(run, startFile)
  const begun = existsSync(started) ? (JSON.parse(readFileSync(started, "utf8")) as DeckHead).deck : undefined
  const deck = pickDeck(decks, begun)
  if (deck === undefined) {
    console.log("the person has no deck")
    process.exitCode = 1
    return
  }
  const raw = await openFold(session, deck)
  writeFileSync(path.join(run, foldFile), `${JSON.stringify(raw)}\n`)
  const fold = scorer.readFold(raw)
  const slides = scorer.slidesOf(fold).map(({ id }) => id)
  const scored = await scorer.benchDeck(fold, { brief, measure: scorer.measure })
  writeFileSync(path.join(run, scoreFile), `${JSON.stringify({ deck, decks: decks.length, ...scored }, null, 2)}\n`)
  const shots = await takeShots(ask, deck, slides)
  shots.forEach((shot, at) => writeFileSync(path.join(run, slideFile(at)), shot))
  if (shots.length > 0) writeFileSync(path.join(run, pictureName), await contactSheet(shots))
  console.log(`deck ${deck} of ${decks.length}: ${slides.length} slide(s), ${shots.length} picture(s)`)
  const fault =
    slides.length === 0
      ? "the deck has no slide"
      : shots.length !== slides.length
        ? `${shots.length} pictures came back for ${slides.length} slides`
        : undefined
  if (fault !== undefined) {
    console.log(fault)
    process.exitCode = 1
  }
}

export const telemetryOf = (record: RunRecord): Record<string, number> => ({
  turns: record.counts.turns,
  toolCalls: record.counts.toolCalls,
  ms: Math.round(record.seconds * 1000),
  inputTokens: record.counts.tokensIn,
  outputTokens: record.counts.tokensOut,
  cost: record.counts.costUsd,
})

export type FirstEdit = { readonly requests: number; readonly tokensIn: number }

type Line = {
  readonly type?: string
  readonly message?: {
    readonly id?: string
    readonly usage?: Readonly<Record<string, number>>
    readonly content?: readonly {
      readonly type?: string
      readonly id?: string
      readonly name?: string
      readonly tool_use_id?: string
      readonly content?: unknown
    }[]
  }
}

const landed = /\\?"runId\\?"/

export const firstEdit = (transcript: string): FirstEdit | undefined => {
  const lines = transcript
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Line)
  const asked = new Map<string, readonly string[]>()
  const seen: string[] = []
  const spent = new Map<string, number>()
  for (const line of lines) {
    const id = line.message?.id
    if (line.type === "assistant" && id !== undefined) {
      if (!spent.has(id)) {
        seen.push(id)
        const usage = line.message?.usage ?? {}
        spent.set(
          id,
          (usage["input_tokens"] ?? 0) +
            (usage["cache_read_input_tokens"] ?? 0) +
            (usage["cache_creation_input_tokens"] ?? 0),
        )
      }
      for (const block of line.message?.content ?? [])
        if (block.type === "tool_use" && block.name?.endsWith("airdesign_execute") === true && block.id !== undefined)
          asked.set(block.id, seen.slice())
    }
    if (line.type === "user")
      for (const block of line.message?.content ?? []) {
        const before = block.tool_use_id === undefined ? undefined : asked.get(block.tool_use_id)
        if (block.type === "tool_result" && before !== undefined && landed.test(JSON.stringify(block.content)))
          return { requests: before.length, tokensIn: before.reduce((sum, each) => sum + (spent.get(each) ?? 0), 0) }
      }
  }
  return undefined
}

export type Scored = {
  readonly arm: string
  readonly brief: string
  readonly index: number
  readonly score: Score
  readonly first?: FirstEdit
}

const middle = (values: readonly number[]) =>
  values.length === 0
    ? "n/a"
    : `${String(Math.round(medianOf(values)))} (${String(Math.min(...values))}-${String(Math.max(...values))})`

export const firstEditReport = (scored: readonly Scored[], arms: readonly string[]): string => {
  const [base, other] = armsOf(scored, arms)
  const firsts = (arm: Arm) =>
    scored
      .filter((each) => arm.scores.includes(each.score))
      .flatMap((each) => (each.first === undefined ? [] : [each.first]))
  const [a, b] = [firsts(base), firsts(other)]
  const row = (label: string, of: (each: FirstEdit) => number) => {
    const p = a.length > 0 && b.length > 0 ? rankSum(a.map(of), b.map(of)).toFixed(3) : "n/a"
    return `| ${label} | ${middle(a.map(of))} | ${middle(b.map(of))} | ${p} |`
  }
  return [
    `## To the first edit\n\nMedian (range) up to the first \`airdesign_execute\` call that landed an edit; ${String(a.length)} and ${String(b.length)} runs reached one.`,
    "",
    `| Metric | ${base.name} | ${other.name} | p (rank sum) |`,
    "| --- | --- | --- | --- |",
    row("Model requests", (each) => each.requests),
    row("Tokens in", (each) => each.tokensIn),
  ].join("\n")
}

export const armsOf = (scored: readonly Scored[], arms: readonly string[]): readonly [Arm, Arm] => {
  const of = (name: string, keep: (each: Scored) => boolean) => ({
    name,
    scores: scored.filter(keep).map((each) => each.score),
  })
  const [base, other] = arms
  if (other !== undefined) return [of(base!, (each) => each.arm === base), of(other, (each) => each.arm === other)]
  return [
    of(`${base} odd runs`, (each) => each.index % 2 === 1),
    of(`${base} even runs`, (each) => each.index % 2 === 0),
  ]
}

export const reportOf = (scorer: Scorer, scored: readonly Scored[], arms: readonly string[]): string => {
  const briefs = [...new Set(scored.map((each) => each.brief))].toSorted()
  const section = (title: string, some: readonly Scored[]) => {
    const [base, other] = armsOf(some, arms)
    return `## ${title}\n\n${scorer.armReport(base, other)}`
  }
  return [
    firstEditReport(scored, arms),
    section("All briefs", scored),
    ...briefs.map((brief) =>
      section(
        brief,
        scored.filter((each) => each.brief === brief),
      ),
    ),
  ].join("\n\n")
}

const report = async (target: string | undefined): Promise<void> => {
  if (target === undefined) throw new Error("usage: node deck.ts report <trial folder>")
  const folder = path.resolve(target)
  const arms = [...new Set(readPlan(folder).groups.map((group) => group.arm))]
  const scored: Scored[] = []
  let unscored = 0
  for (const record of readRecords(folder)) {
    if (record.outcome.kind !== "done") continue
    const file = path.join(folder, "runs", record.id, String(record.attempt), scoreFile)
    if (!existsSync(file)) {
      unscored += 1
      continue
    }
    const score = JSON.parse(readFileSync(file, "utf8")) as Score
    const transcript = path.join(folder, "runs", record.id, String(record.attempt), "transcript.jsonl")
    const first = existsSync(transcript) ? firstEdit(readFileSync(transcript, "utf8")) : undefined
    scored.push({
      arm: record.arm,
      brief: record.brief ?? "",
      index: record.index,
      score: { ...score, telemetry: telemetryOf(record) },
      ...(first === undefined ? {} : { first }),
    })
  }
  console.log(reportOf(await loadScorer(), scored, arms))
  if (unscored > 0) console.log(`\n${unscored} finished run(s) left no ${scoreFile} and are left out.`)
}

if (import.meta.main) {
  const [command, target] = process.argv.slice(2)
  if (command === "start") await start()
  else if (command === "score") await score()
  else if (command === "report") await report(target)
  else {
    console.error("usage: node deck.ts start|score|report <trial folder>")
    process.exitCode = 2
  }
}
