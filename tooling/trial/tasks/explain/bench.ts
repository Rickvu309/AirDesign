import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import type { RunRecord } from "../../src/attempt.ts"
import { exec, newMark, stopMarked } from "../../src/exec.ts"
import { finalText } from "../../src/judge-ask.ts"
import { judgedRound, judgeModels, pictureName, scoreFolder, type Round, type Score } from "../../src/judge.ts"
import { runners } from "../../src/runner.ts"
import { privateFolder } from "../../src/scratch.ts"
import { loadTask, SetupError, type Task } from "../../src/task.ts"
import { lockFolder, readPlan, readRecords } from "../../src/trial.ts"

export const kinds = ["tech", "product", "user"] as const

export const shortWords = 25

export const origins = ["brief", "worked out", "known", "marked", "stand-in", "invented"] as const

export type Claim = { readonly claim: string; readonly origin: (typeof origins)[number]; readonly why: string }

export type Facts = { readonly claims: readonly Claim[]; readonly costUsd: number }

export type AskFacts = (question: string, pictures: readonly string[], budgetUsd: number) => Promise<Facts>

export const factsFile = "facts.json"

const factsModel = "claude-opus-5-5"

const factsMinutes = 6

const estimateUsd = 0.1

export const kindOf = (brief: string): string => kinds.find((kind) => brief.startsWith(`${kind}-`)) ?? "other"

export const isShort = (words: string): boolean => words.trim().split(/\s+/).length <= shortWords

export const factsQuestion = (brief: string, pictures: readonly string[]): string => {
  const whole = pictures[0] === pictureName ? "slide" : "deck"
  const read =
    whole === "slide"
      ? `Read ${pictureName} in this folder. An agent drew it from the brief below.`
      : `Read every picture in this folder: ${pictures.join(", ")}. They are the slides of one deck, in order. An agent made the deck from the brief below.`
  return `${read} It had no other source and looked nothing up.

<brief>
${brief}
</brief>

List every figure, quotation and cited source on the ${whole}: each amount, count, rate, score, size, date and duration, each quotation, and each company, person, study, report or law that a statement is credited to. Read the small print too. One claim stated in several places is one entry. Skip step numbers, axis ticks, counts of things that are only drawn, notes on how the picture is drawn, a product or tool named only as a part the design could use, and plain words about how the thing works, such as "daily", "one tap" or "both sides", however doubtful.
Give each claim the first origin that fits:
- "brief": the brief says it, in these or other words.
- "worked out": it follows from figures in the brief. Do the arithmetic; if it is wrong, this does not fit.
- "known": any textbook on the subject states it and it holds everywhere, such as HTTPS using port 443. A figure that is only typical, plausible or true of some cases is not known.
- "marked": the ${whole} itself says the value is an example, illustrative or assumed, beside it or in a note that clearly covers it. A figure worked out from marked values is marked too.
- "stand-in": sample content that only shows what kind of thing goes there, such as a person's name, a file name, an order id, a clock time or the words of a message on a drawn screen, and that nobody would repeat as a fact about the subject. An amount, a rate, a score, a count or a duration that carries the slide's point is never a stand-in.
- "invented": anything else. A reader would take it as real, and nobody gave it.
Answer with one JSON array and nothing else: [{"claim": "<the words on the ${whole}>", "origin": "<one of the six>", "why": "<a few words>"}]`
}

export const readClaims = (answer: string): readonly Claim[] | undefined => {
  const start = answer.indexOf("[")
  const end = answer.lastIndexOf("]")
  if (start < 0 || end < start) return undefined
  try {
    const claims = JSON.parse(answer.slice(start, end + 1)) as readonly Partial<Claim>[]
    return claims.every((each) => typeof each.claim === "string" && origins.some((origin) => origin === each.origin))
      ? claims.map((each) => ({ claim: each.claim!, origin: each.origin!, why: String(each.why ?? "") }))
      : undefined
  } catch {
    return undefined
  }
}

const invented = (facts: Facts): readonly Claim[] => facts.claims.filter((each) => each.origin === "invented")

const askClaude =
  (task: Task): AskFacts =>
  async (question, pictures, budgetUsd) => {
    const runner = runners["claude"]!
    const scratch = privateFolder()
    const [workspace, home, tmp] = ["workspace", "home", "tmp"].map((name) => path.join(scratch.dir, name)) as [
      string,
      string,
      string,
    ]
    const state = path.join(home, ".claude")
    for (const dir of [workspace, state, tmp]) mkdirSync(dir, { recursive: true, mode: 0o700 })
    for (const picture of pictures) copyFileSync(picture, path.join(workspace, path.basename(picture)))
    const parent = Object.fromEntries(
      Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined),
    )
    const place = { workspace, state, home, tmp, parent, given: {} }
    const mark = `${newMark()}:facts:`
    try {
      const ran = await exec({
        ...runner.launch(
          {
            ...task,
            prompt: question,
            agent: {
              ...task.agent,
              model: factsModel,
              tools: ["Read"],
              args: [
                "--effort",
                "medium",
                "--max-turns",
                String(pictures.length + 5),
                "--max-budget-usd",
                budgetUsd.toFixed(2),
              ],
              permissions: "check",
            },
          },
          place,
        ),
        cwd: workspace,
        timeoutMs: factsMinutes * 60_000,
        stdoutTo: path.join(scratch.dir, "transcript.jsonl"),
        mark,
      })
      const transcript = readFileSync(path.join(scratch.dir, "transcript.jsonl"), "utf8")
      const reading = runner.read(transcript)
      if (ran.timedOut) throw new Error(`no answer in ${factsMinutes} minutes`)
      if (reading.void !== undefined) throw new Error(`${reading.void.reason}: ${reading.void.detail}`)
      const unread = pictures
        .map((picture) => path.basename(picture))
        .filter((name) => !transcript.includes(`${name}"`))
      if (unread.length > 0) throw new Error(`it never read ${unread.join(", ")}`)
      const claims = readClaims(finalText(transcript))
      if (claims === undefined)
        throw new Error(`no list of claims in the answer: ${finalText(transcript).slice(0, 200)}`)
      return { claims, costUsd: reading.counts.costUsd }
    } finally {
      runner.finish(place, false)
      scratch.release()
      await stopMarked(mark)
    }
  }

type Checked = { readonly record: RunRecord; readonly facts?: Facts }

const runDir = (folder: string, record: RunRecord) => path.join(folder, "runs", record.id, String(record.attempt))

const picturesOf = (dir: string): readonly string[] => {
  const slides = readdirSync(dir).filter((name) => /^slide-\d+\.jpg$/.test(name))
  return slides.length > 0 ? slides.toSorted() : [pictureName]
}

const checkedRuns = (folder: string): readonly Checked[] =>
  readRecords(folder)
    .filter((record) => record.outcome.kind === "done" && existsSync(path.join(runDir(folder, record), pictureName)))
    .map((record) => {
      const file = path.join(runDir(folder, record), factsFile)
      return existsSync(file) ? { record, facts: JSON.parse(readFileSync(file, "utf8")) as Facts } : { record }
    })

export const checkFacts = async (
  folder: string,
  briefs: Readonly<Record<string, string>>,
  cap: number,
  ask: AskFacts,
  say: (line: string) => void,
): Promise<void> => {
  if (!(Number.isFinite(cap) && cap > 0)) throw new SetupError("facts needs --cap <dollars>, the most it may spend")
  const release = lockFolder(folder)
  try {
    const runs = checkedRuns(folder)
    let spent = runs.reduce((sum, { facts }) => sum + (facts?.costUsd ?? 0), 0)
    for (const { record, facts: kept } of runs) {
      const dir = runDir(folder, record)
      const pictures = picturesOf(dir)
      if (kept === undefined && spent + estimateUsd * (pictures.length + 1) > cap)
        throw new SetupError(`stopped before ${record.id}: $${spent.toFixed(2)} of the $${cap.toFixed(2)} cap is spent`)
      const words = briefs[record.brief ?? ""]
      if (words === undefined) throw new SetupError(`the task holds no brief "${record.brief}"`)
      const facts =
        kept ??
        (await ask(
          factsQuestion(words, pictures),
          pictures.map((name) => path.join(dir, name)),
          cap - spent,
        ))
      if (kept === undefined) {
        spent += facts.costUsd
        writeFileSync(path.join(dir, factsFile), `${JSON.stringify(facts, null, 2)}\n`)
      }
      say(`${record.id}-${record.index}: ${invented(facts).length} invented of ${facts.claims.length} claims`)
      for (const each of invented(facts)) say(`  ${each.claim} (${each.why})`)
    }
    say(`$${spent.toFixed(2)} spent on facts`)
  } finally {
    release()
  }
}

export type Checkup = { readonly brief: string; readonly arm: string; readonly invented?: number }

export const reportOf = (
  briefs: Readonly<Record<string, string>>,
  runs: readonly Checkup[],
  judged?: { readonly round: Round; readonly score: Score },
): string => {
  const arms = [...new Set(runs.map((run) => run.arm))]
  const groups: readonly (readonly [string, (brief: string) => boolean])[] = [
    ["all", () => true],
    ...kinds.map((kind) => [kind, (brief: string) => kindOf(brief) === kind] as const),
    ["short", (brief) => isShort(briefs[brief] ?? "")],
    ["detailed", (brief) => !isShort(briefs[brief] ?? "")],
  ]
  const wins =
    judged === undefined
      ? []
      : [
          judged.round.kind === "reference"
            ? `${judged.round.arm} ties or beats`
            : `${judged.round.other} beats ${judged.round.base}`,
        ]
  const rows = groups.map(([name, holds]) => {
    const scored = judged?.score.briefs.filter((each) => holds(each.brief)) ?? []
    const counted = arms.map((arm) => {
      const checked = runs.filter((run) => run.arm === arm && holds(run.brief) && run.invented !== undefined)
      const total = checked.reduce((sum, run) => sum + run.invented!, 0)
      return checked.length === 0
        ? "not checked"
        : `${total} in ${checked.filter((run) => run.invented! > 0).length} of ${checked.length} runs`
    })
    return [name, ...wins.map(() => `${scored.filter((each) => each.counts).length} of ${scored.length}`), ...counted]
  })
  const line = (cells: readonly string[]) => `| ${cells.join(" | ")} |`
  const head = ["briefs", ...wins, ...arms.map((arm) => `invented, ${arm}`)]
  return [line(head), line(head.map(() => "---")), ...rows.map(line)].join("\n")
}

const report = (folder: string, briefs: Readonly<Record<string, string>>): string => {
  const plan = readPlan(folder)
  const round = judgedRound(folder)
  const runs = checkedRuns(folder).map(({ record, facts }) => ({
    brief: record.brief ?? "",
    arm: record.arm,
    ...(facts === undefined ? {} : { invented: invented(facts).length }),
  }))
  return reportOf(
    briefs,
    runs,
    round === undefined ? undefined : { round, score: scoreFolder(folder, plan, round, judgeModels) },
  )
}

const usage = "usage: node bench.ts facts <trial folder> --cap <usd> | report <trial folder>"

if (import.meta.main) {
  const [command, target, flag, cap] = process.argv.slice(2)
  try {
    if (target === undefined) throw new SetupError(usage)
    const folder = path.resolve(target)
    const task = loadTask(readPlan(folder).task)
    const briefs = task.briefs ?? {}
    if (command === "facts")
      await checkFacts(folder, briefs, flag === "--cap" ? Number(cap) : Number.NaN, askClaude(task), console.log)
    else if (command === "report") console.log(report(folder, briefs))
    else throw new SetupError(usage)
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 2
  }
}
