import { createCanvas, loadImage } from "@napi-rs/canvas"
import { createHash } from "node:crypto"
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { assertJudgeVendor } from "../../judge/judge-models.mjs"
import { removeTree } from "./scratch.ts"
import { SetupError } from "./task.ts"
import { lockFolder, readPlan, readRecords, type Plan } from "./trial.ts"

export type Pick = "A" | "B" | "tie"

export type Answer = { readonly pick: Pick; readonly reason: string; readonly costUsd: number }

export type Call = {
  readonly id: string
  readonly pair: string
  readonly brief: string
  readonly build: number
  readonly model: string
  readonly order: "ab" | "ba"
  readonly first: string
  readonly second: string
}

export class JudgeFailed extends Error {
  readonly costUsd: number

  constructor(message: string, costUsd: number) {
    super(message)
    this.costUsd = costUsd
  }
}

export type Ask = (call: Call, folder: string, budgetUsd: number) => Promise<Answer>

export const judgeModels = ["claude-opus-5-5", "claude-sonnet-5-5"] as const

export const callEstimateUsd: Readonly<Record<string, number>> = {
  "claude-opus-5-5": 0.075,
  "claude-sonnet-5-5": 0.04,
}

export const picturePrompt = `Two slides are in this folder: A.png and B.png. Read both images.
They show the same exhibit: the same data and the same claim. Wording may differ slightly, and a blank patch on a slide is a redaction: ignore it.
A client CEO will look at one of them for ten seconds. With which slide does the claim in the title land harder and faster, as from a top firm's graphics team? The emphasis falls on the numbers that prove the claim, the size of the story is visible, and the slide looks like the work of a top strategy firm's graphics team rather than a generic template.
If neither is clearly better, call a tie.
Answer with one line of JSON and nothing else: {"pick": "A" or "B" or "tie", "reason": "<one or two sentences>"}`

export type Round =
  | { readonly kind: "reference"; readonly arm: string; readonly refs: string }
  | { readonly kind: "arms"; readonly base: string; readonly other: string }

export const pictureName = "slide.jpg"

const judgeDir = (folder: string) => path.join(folder, "judge")

const ledgerFile = (folder: string) => path.join(judgeDir(folder), "ledger.jsonl")

const answerFile = (folder: string, id: string) => path.join(judgeDir(folder), "answers", `${id}.json`)

const shortModel = (model: string) => model.replace(/^claude-/, "").replace(/-\d.*$/, "")

export const roundOf = (plan: Plan, refs: string | undefined): Round => {
  const arms = [...new Set(plan.groups.map((group) => group.arm))]
  if (plan.groups.some((group) => group.brief === undefined))
    throw new SetupError(`${plan.task} has no briefs; judge reads only a trial of an exhibit task`)
  if (plan.kind !== "run") throw new SetupError("judge reads a trial run, not a noise trial")
  if (arms.length === 1) {
    if (refs === undefined)
      throw new SetupError(`a trial of one arm is judged against references: pass --refs <folder of <brief>.png>`)
    return { kind: "reference", arm: arms[0]!, refs }
  }
  if (arms.length === 2) {
    if (refs !== undefined) throw new SetupError("a trial of two arms is judged arm against arm; drop --refs")
    return { kind: "arms", base: arms[0]!, other: arms[1]! }
  }
  throw new SetupError(`judge compares one arm with references or two arms; this trial has ${arms.length}`)
}

export const pictures = (folder: string): Map<string, string | null> => {
  const found = new Map<string, string | null>()
  for (const record of readRecords(folder)) {
    if (record.outcome.kind !== "done" || record.brief === undefined) continue
    const file = path.join(folder, "runs", record.id, String(record.attempt), pictureName)
    found.set(`${record.brief}/${record.arm}/${record.index}`, existsSync(file) ? file : null)
  }
  return found
}

const refFor = (refs: string, brief: string): string | undefined => {
  const file = path.join(refs, `${brief}.png`)
  return existsSync(file) ? file : undefined
}

export type Pair = {
  readonly id: string
  readonly brief: string
  readonly build: number
  readonly first: string
  readonly second: string
}

export type Decided = { readonly brief: string; readonly build: number; readonly side: Side }

export type Builds = {
  readonly pairs: readonly Pair[]
  readonly decided: readonly Decided[]
  readonly open: readonly string[]
}

export const buildsOf = (plan: Plan, round: Round, found: ReadonlyMap<string, string | null>): Builds => {
  const pairs: Pair[] = []
  const decided: Decided[] = []
  const open = new Set<string>()
  for (const brief of new Set(plan.groups.map((group) => group.brief!))) {
    const ref = round.kind === "reference" ? refFor(round.refs, brief) : undefined
    if (round.kind === "reference" && ref === undefined) continue
    for (let build = 1; build <= plan.runs; build += 1) {
      const first = round.kind === "reference" ? ref : found.get(`${brief}/${round.base}/${build}`)
      const second = found.get(`${brief}/${round.kind === "reference" ? round.arm : round.other}/${build}`)
      if (first === undefined || second === undefined) open.add(brief)
      else if (first !== null && second !== null) pairs.push({ id: `${brief}-${build}`, brief, build, first, second })
      else decided.push({ brief, build, side: first === second ? "tie" : first === null ? "second" : "first" })
    }
  }
  return { pairs, decided, open: [...open] }
}

export const callsOf = (pairs: readonly Pair[], models: readonly string[]): Call[] =>
  pairs.flatMap((pair) =>
    models.flatMap((model) =>
      (["ab", "ba"] as const).map((order) => ({
        id: `${pair.id}-${shortModel(model)}-${order}`,
        pair: pair.id,
        brief: pair.brief,
        build: pair.build,
        model,
        order,
        first: pair.first,
        second: pair.second,
      })),
    ),
  )

export const frame = { width: 1600, height: 1000, inner: { width: 1520, height: 920 }, ground: "rgb(230 230 230)" }

export const framed = async (file: string): Promise<Buffer> => {
  const image = await loadImage(readFileSync(file))
  const canvas = createCanvas(frame.width, frame.height)
  const context = canvas.getContext("2d")
  context.fillStyle = frame.ground
  context.fillRect(0, 0, frame.width, frame.height)
  const scale = Math.min(frame.inner.width / image.width, frame.inner.height / image.height)
  const width = Math.round(image.width * scale)
  const height = Math.round(image.height * scale)
  context.imageSmoothingQuality = "high"
  context.drawImage(
    image,
    Math.round((frame.width - width) / 2),
    Math.round((frame.height - height) / 2),
    width,
    height,
  )
  return canvas.toBuffer("image/png")
}

const pairFolder = (folder: string, id: string) =>
  path.join(judgeDir(folder), "pairs", createHash("sha256").update(id).digest("hex").slice(0, 12))

export const writePair = async (
  folder: string,
  call: Call,
  frames: Map<string, Promise<Buffer>> = new Map(),
): Promise<string> => {
  const dir = pairFolder(folder, call.id)
  removeTree(dir)
  mkdirSync(dir, { recursive: true })
  const [a, b] = call.order === "ab" ? [call.first, call.second] : [call.second, call.first]
  for (const [name, file] of [
    ["A.png", a],
    ["B.png", b],
  ] as const) {
    if (!frames.has(file)) frames.set(file, framed(file))
    writeFileSync(path.join(dir, name), await frames.get(file)!)
  }
  return dir
}

export const spentUsd = (folder: string): number => {
  const file = ledgerFile(folder)
  if (!existsSync(file)) return 0
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .reduce((sum, line, at) => {
      let cost: unknown
      try {
        cost = (JSON.parse(line) as { costUsd?: unknown }).costUsd
      } catch {}
      if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0)
        throw new SetupError(`line ${at + 1} of ${file} holds no cost; mend it before judging again`)
      return sum + cost
    }, 0)
}

const charge = (folder: string, call: Call, costUsd: number) =>
  appendFileSync(
    ledgerFile(folder),
    `${JSON.stringify({ id: call.id, model: call.model, costUsd, at: new Date().toISOString() })}\n`,
  )

export const estimateUsd = (model: string): number => {
  const estimate = callEstimateUsd[model]
  if (estimate === undefined) throw new SetupError(`no cost estimate for judge model "${model}"`)
  return estimate
}

export type Answered = Call & Answer

export const readAnswers = (folder: string): Map<string, Answered> => {
  const dir = path.join(judgeDir(folder), "answers")
  if (!existsSync(dir)) return new Map()
  return new Map(
    readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => {
        const answer = JSON.parse(readFileSync(path.join(dir, name), "utf8")) as Answered
        return [answer.id, answer] as const
      }),
  )
}

export type JudgeOptions = {
  readonly cap: number
  readonly dry: boolean
  readonly models: readonly string[]
  readonly ask: Ask
  readonly say: (line: string) => void
}

export type JudgeResult = {
  readonly planned: number
  readonly waiting: number
  readonly plannedUsd: number
  readonly spentUsd: number
  readonly asked: number
  readonly failed: number
  readonly stopped?: string
}

const money = (usd: number) => `$${usd.toFixed(2)}`

export const runJudge = async (folder: string, round: Round, options: JudgeOptions): Promise<JudgeResult> => {
  if (!(Number.isFinite(options.cap) && options.cap > 0))
    throw new SetupError("judge needs --cap <dollars>, the most it may spend on judges")
  const release = lockFolder(folder)
  try {
    return await judgeLocked(folder, round, options)
  } finally {
    release()
  }
}

const judgeLocked = async (folder: string, round: Round, options: JudgeOptions): Promise<JudgeResult> => {
  for (const model of options.models) assertJudgeVendor({ model, vendor: "anthropic" }, { recording: true })
  const plan = readPlan(folder)
  const calls = callsOf(buildsOf(plan, round, pictures(folder)).pairs, options.models)
  const answered = readAnswers(folder)
  const waiting = calls.filter((call) => !answered.has(call.id))
  const plannedUsd = waiting.reduce((sum, call) => sum + estimateUsd(call.model), 0)
  const before = spentUsd(folder)
  const frames = new Map<string, Promise<Buffer>>()
  const base = { planned: calls.length, waiting: waiting.length, plannedUsd, spentUsd: before }
  if (options.dry) {
    for (const call of waiting) await writePair(folder, call, frames)
    return { ...base, asked: 0, failed: 0 }
  }
  let asked = 0
  const failed = 0
  for (const call of waiting) {
    const spent = spentUsd(folder)
    if (spent + estimateUsd(call.model) > options.cap)
      return {
        ...base,
        spentUsd: spent,
        asked,
        failed,
        stopped: `stopped before ${call.id}: ${money(spent)} spent, and its ${money(estimateUsd(call.model))} would pass the cap of ${money(options.cap)}`,
      }
    const dir = await writePair(folder, call, frames)
    const held = estimateUsd(call.model)
    charge(folder, call, held)
    let answer: Answer | undefined
    let error: string | undefined
    let reported = 0
    try {
      answer = await options.ask(call, dir, Math.floor((options.cap - spent) * 100) / 100)
      reported = answer.costUsd
    } catch (thrown) {
      error = thrown instanceof Error ? thrown.message : String(thrown)
      if (thrown instanceof JudgeFailed) reported = thrown.costUsd
    }
    asked++
    if (Number.isFinite(reported) && reported > held) charge(folder, call, reported - held)
    if (answer === undefined)
      return {
        ...base,
        spentUsd: spentUsd(folder),
        asked,
        failed: failed + 1,
        stopped: `stopped at ${call.id}, which failed: ${error?.split("\n")[0] ?? "no answer"}; run the same command again to go on`,
      }
    mkdirSync(path.dirname(answerFile(folder, call.id)), { recursive: true })
    writeFileSync(answerFile(folder, call.id), `${JSON.stringify({ ...call, ...answer }, null, 2)}\n`)
    options.say(`${call.id} ${answer.pick} ${money(answer.costUsd)}`)
  }
  return { ...base, spentUsd: spentUsd(folder), asked, failed }
}

export type Side = "first" | "second" | "tie" | "split"

export const sideOf = (answer: Pick, order: "ab" | "ba"): Side =>
  answer === "tie" ? "tie" : (answer === "A") === (order === "ab") ? "first" : "second"

type Read = { readonly pick: Pick; readonly order: "ab" | "ba" }

const orderSide = (answers: readonly Read[]): Side => {
  const sum = answers.reduce((total, answer) => {
    const side = sideOf(answer.pick, answer.order)
    return total + (side === "first" ? 1 : side === "second" ? -1 : 0)
  }, 0)
  return sum > 0 ? "first" : sum < 0 ? "second" : "tie"
}

export const pairVerdict = (answers: readonly Read[]): Side => {
  const ab = answers.filter((answer) => answer.order === "ab")
  const ba = answers.filter((answer) => answer.order === "ba")
  if (ab.length === 0 || ba.length === 0)
    throw new SetupError("a pair has a verdict only when it was read in both display orders; ask the missing order")
  const first = orderSide(ab)
  return first === orderSide(ba) ? first : "split"
}

export type BriefScore = { readonly brief: string; readonly builds: readonly Side[]; readonly counts: boolean }

export type Score = {
  readonly round: Round["kind"]
  readonly briefs: readonly BriefScore[]
  readonly n: number
  readonly m: number
  readonly unjudged: readonly string[]
  readonly splits: readonly string[]
  readonly judged: number
}

export const counts = (round: Round["kind"], side: Side): boolean =>
  round === "reference" ? side === "second" || side === "tie" : side === "second"

const settled = (pair: string, models: readonly string[], answered: ReadonlyMap<string, Answered>): Side => {
  const third = [...answered.values()].filter((answer) => answer.pair === pair && !models.includes(answer.model))
  return third.some((answer) => answer.order === "ab") && third.some((answer) => answer.order === "ba")
    ? pairVerdict(third)
    : "split"
}

export const scoreRound = (
  round: Round["kind"],
  calls: readonly Call[],
  answered: ReadonlyMap<string, Answered>,
  decided: readonly Decided[] = [],
  open: readonly string[] = [],
): Score => {
  const briefs = [...new Set([...calls, ...decided].map((each) => each.brief).concat(open))]
  const scored: BriefScore[] = []
  const unjudged: string[] = []
  const splits: string[] = []
  const models = [...new Set(calls.map((call) => call.model))]
  let pairs = 0
  for (const brief of briefs) {
    const mine = calls.filter((call) => call.brief === brief)
    if (open.includes(brief) || mine.some((call) => !answered.has(call.id))) {
      unjudged.push(brief)
      continue
    }
    const judged = [...new Set(mine.map((call) => call.build))].map((build) => {
      const asked = mine.filter((call) => call.build === build)
      const read = pairVerdict(asked.map((call) => answered.get(call.id)!))
      const side = read === "split" ? settled(asked[0]!.pair, models, answered) : read
      pairs++
      if (side === "split") splits.push(asked[0]!.pair)
      return { build, side }
    })
    const builds = [...judged, ...decided.filter((each) => each.brief === brief)]
      .toSorted((a, b) => a.build - b.build)
      .map((each) => each.side)
    const wins = builds.filter((side) => counts(round, side)).length
    scored.push({ brief, builds, counts: wins * 2 > builds.length })
  }
  return {
    round,
    briefs: scored,
    n: scored.filter((brief) => brief.counts).length,
    m: scored.length,
    unjudged,
    splits,
    judged: pairs,
  }
}

export const barOf = (m: number): number => Math.ceil((m * 2) / 3)

export const scoreLine = (score: Score, round: Round): string => {
  const head =
    round.kind === "reference"
      ? `${round.arm} picked or tied on ${score.n} of ${score.m} briefs against the references`
      : `${round.other} beats ${round.base} on ${score.n} of ${score.m} briefs${score.m === 0 ? "" : `; better needs at least ${barOf(score.m)} of ${score.m}, so ${score.n >= barOf(score.m) ? "it is better" : "not shown better"}`}`
  const pairs = `${score.judged - score.splits.length} of ${score.judged} pairs decided in both orders, ${score.splits.length} split`
  const line = `${pairs}; ${head}`
  return score.unjudged.length === 0
    ? line
    : `${line} (${score.unjudged.length} not fully built or judged: ${score.unjudged.join(", ")})`
}

export const splitLines = (folder: string, score: Score): string[] =>
  score.splits.map(
    (pair) =>
      `split: ${pair}, read in ${(["ab", "ba"] as const)
        .map((order) => pairFolder(folder, `${pair}-${shortModel(judgeModels[0])}-${order}`))
        .join(" and ")}`,
  )

type Third = { readonly pick: Pick; readonly reason?: string }

export const recordDecider = (folder: string, plan: Plan, round: Round, file: string): number => {
  const given = JSON.parse(readFileSync(file, "utf8")) as {
    model?: string
    vendor?: string
    answers?: Record<string, { ab?: Third; ba?: Third }>
  }
  const { model = "", vendor = "", answers = {} } = given
  try {
    assertJudgeVendor({ model, vendor }, { recording: true })
  } catch (error) {
    throw new SetupError(`--decides: ${error instanceof Error ? error.message : String(error)}`)
  }
  if ((judgeModels as readonly string[]).includes(model))
    throw new SetupError(`--decides takes a third judge; ${model} already judged every pair`)
  const builds = buildsOf(plan, round, pictures(folder))
  const calls = callsOf(builds.pairs, judgeModels)
  const score = scoreRound(round.kind, calls, readAnswers(folder), builds.decided, builds.open)
  for (const [pair, both] of Object.entries(answers)) {
    if (!score.splits.includes(pair))
      throw new SetupError(`--decides: ${pair} is not a split, so there is nothing to settle`)
    for (const order of ["ab", "ba"] as const)
      if (!["A", "B", "tie"].includes(both[order]?.pick ?? ""))
        throw new SetupError(`--decides: ${pair} needs a pick of A, B or tie in both orders, ab and ba`)
  }
  for (const [pair, both] of Object.entries(answers))
    for (const order of ["ab", "ba"] as const) {
      const call = calls.find((each) => each.pair === pair && each.order === order)!
      const id = `${pair}-${shortModel(model)}-${order}`
      const answer = { ...call, id, model, pick: both[order]!.pick, reason: both[order]!.reason ?? "", costUsd: 0 }
      mkdirSync(path.dirname(answerFile(folder, id)), { recursive: true })
      writeFileSync(answerFile(folder, id), `${JSON.stringify(answer, null, 2)}\n`)
    }
  return Object.keys(answers).length
}

export const judgedRound = (folder: string): Round | undefined => {
  const file = path.join(judgeDir(folder), "round.json")
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Round) : undefined
}

export const keepRound = (folder: string, round: Round): void => {
  mkdirSync(judgeDir(folder), { recursive: true })
  writeFileSync(path.join(judgeDir(folder), "round.json"), `${JSON.stringify(round, null, 2)}\n`)
}

export const scoreFolder = (folder: string, plan: Plan, round: Round, models: readonly string[]): Score => {
  const builds = buildsOf(plan, round, pictures(folder))
  return scoreRound(round.kind, callsOf(builds.pairs, models), readAnswers(folder), builds.decided, builds.open)
}
