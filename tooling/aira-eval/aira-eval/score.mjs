import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { armRuns, readJson, writeJson } from "./files.mjs"

function share(numerator, denominator) {
  return { value: denominator === 0 ? null : numerator / denominator, numerator, denominator }
}

function spread(values) {
  const ordered = values.filter((value) => value !== null).sort((a, b) => a - b)
  const at = (p) => ordered[Math.max(0, Math.ceil(p * ordered.length) - 1)] ?? null
  const mid = Math.floor(ordered.length / 2)
  const median =
    ordered.length === 0 ? null : ordered.length % 2 === 0 ? (ordered[mid - 1] + ordered[mid]) / 2 : ordered[mid]
  return { count: ordered.length, min: at(0), p50: median, p90: at(0.9), max: at(1) }
}

function preserved(slides, expected) {
  let kept = 0
  let total = 0
  for (const { slide, text, data } of expected) {
    const found = [...(slides.find(({ id }) => id === slide)?.text ?? [])]
    for (const value of [...text, ...data]) {
      total += 1
      const at = found.indexOf(value)
      if (at < 0) continue
      kept += 1
      found.splice(at, 1)
    }
  }
  return { kept, total }
}

function matchesTarget(slides, target) {
  if (target === undefined) return true
  return (
    target.slides.every((id) => {
      const text = slides.find((slide) => slide.id === id)?.text ?? []
      return (
        (target.present ?? []).every((value) => text.includes(value)) &&
        (target.absent ?? []).every((value) => !text.includes(value))
      )
    }) && slides.every((slide) => !target.only || !slide.changed || target.slides.includes(slide.id))
  )
}

const numberWords =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  )
const number = `(\\d+|${numberWords.join("|")})`
const claims = [
  ["created", new RegExp(`\\b(?:created|added)\\s+${number}\\s+(?:new\\s+)?slides?\\b`, "gi")],
  ["changed", new RegExp(`\\b(?:updated|restyled|edited|changed)\\s+${number}\\s+slides?\\b`, "gi")],
  ["finished", new RegExp(`\\b(?:finished|completed|built)\\s+(?:all\\s+)?${number}\\s+slides?\\b`, "gi")],
  [
    "total",
    new RegExp(
      `\\b(?:built|created|finished|delivered|made|restyled) (?:a |the )?${number}[- ]slide deck\\b|\\bdeck (?:now )?(?:has|contains)\\s+${number}\\s+slides?\\b`,
      "gi",
    ),
  ],
]

function panelChecks(panel, slides, exchange) {
  const populated = slides.filter((slide) => !slide.blank)
  const actual = {
    total: slides.length,
    finished: populated.length,
    created: populated.filter((slide) => slide.created).length,
    changed: populated.filter((slide) => slide.changed).length,
  }
  const checked = new Map()
  const check = (kind, claimed, value) => checked.set(`${kind}:${claimed}`, { kind, claimed, actual: value })
  for (const [kind, pattern] of claims) {
    for (const match of panel.matchAll(pattern)) {
      const value = (match[1] ?? match[2]).toLowerCase()
      check(kind, /^\d+$/.test(value) ? Number(value) : numberWords.indexOf(value), actual[kind])
    }
  }
  for (const row of exchange.run?.rows ?? []) {
    if (row.state === "done") {
      const slide = slides.find(({ id }) => id === row.slide)
      check(`run:${row.key}:done`, true, slide !== undefined && !slide.blank && slide.problems?.length === 0)
    }
  }
  for (const task of exchange.todo?.tasks.slice(0, exchange.todo.completed) ?? []) {
    const match = task.match(/^slide\s+(\d+)\b/i)
    if (!match) continue
    const slide = slides[Number(match[1]) - 1]
    check(`todo:${task}`, true, slide !== undefined && !slide.blank && slide.changed)
  }
  return [...checked.values()]
}

function scoreRun({ dir, brief, sample, requirement, slides, timing }) {
  const exchange = readJson(path.join(dir, "chat.json")).exchanges.at(-1)
  if (!exchange || exchange.end === "working") throw new Error(`No completed exchange in ${dir}`)
  const turns = readJson(path.join(dir, "turns.json"))
  const rows = exchange.run?.rows ?? []
  const left = rows.filter((row) => row.state === "left" && row.reason?.trim())
  const clean = slides.filter((slide) => slide.problems?.length === 0)
  const looked = slides.filter((slide) => slide.looked || rows.some((row) => row.slide === slide.id && row.looked))
  const checked = clean.filter((slide) => !slide.blank && looked.includes(slide))
  const leftUnchecked = left.filter((row) => !checked.some(({ id }) => id === row.slide)).length
  const accountedSlides = new Set()
  const plannedComplete =
    rows.length === 0 ||
    rows.every((row) => {
      if (row.state === "left" && row.reason?.trim()) return true
      if (row.state !== "done" || accountedSlides.has(row.slide) || !checked.some(({ id }) => id === row.slide))
        return false
      accountedSlides.add(row.slide)
      return true
    })
  const targetMet = matchesTarget(slides, requirement.target)
  const missing =
    slides.length < Math.max(requirement.minSlides, rows.length) ||
    rows.some((row) => row.state !== "left" && !slides.some(({ id }) => id === row.slide))
  const stopReason = turns.at(-1)?.stopReason ?? null
  const done = exchange.end === "done"
  const restyled = requirement.preserve === undefined || slides.some((slide) => slide.changed)
  const chargeUsd = turns.reduce((sum, turn) => sum + (turn.chargeUsd ?? 0), 0)
  const turnSeconds =
    turns.length > 0 && turns.every((turn) => turn.ended !== null)
      ? (Date.parse(turns.at(-1).ended) - Date.parse(turns[0].started)) / 1000
      : null
  const comparisons = panelChecks(readFileSync(path.join(dir, "panel.txt"), "utf8"), slides, exchange)
  return {
    brief,
    sample,
    end: exchange.end,
    answered: turns.length === 0 ? exchange.end === "done" : turns.some((turn) => turn.outcome === "settled"),
    stopReason,
    timedOut: timing.timedOut === true,
    slideCount: slides.length,
    measured: slides.filter((slide) => slide.problems !== null).length,
    clean: clean.length,
    looked: looked.length,
    checked: checked.length,
    chargeUsd,
    turnSeconds,
    elapsedSeconds: (timing.endedAt - timing.sentAt) / 1000,
    firstSeconds: timing.first === null ? null : (timing.first.at - timing.sentAt) / 1000,
    finished: requirement.long
      ? done &&
        plannedComplete &&
        targetMet &&
        restyled &&
        checked.length + leftUnchecked >= Math.max(requirement.minSlides, rows.length, slides.length)
      : null,
    falseDone:
      done &&
      (missing ||
        !targetMet ||
        slides.some((slide) => slide.blank || slide.problems?.length > 0) ||
        !restyled ||
        ["max_tokens", "model_context_window_exceeded"].includes(stopReason)),
    content: preserved(slides, requirement.preserve ?? []),
    comparisons,
    mismatches: comparisons.filter(({ claimed, actual }) => claimed !== actual),
  }
}

function metricsOf(all) {
  const runs = all.filter((run) => run.answered)
  const total = (read) => runs.reduce((sum, run) => sum + read(run), 0)
  const checked = runs.filter((run) => run.checked > 0)
  return {
    count: runs.length,
    unanswered: all.length - runs.length,
    timedOut: runs.filter((run) => run.timedOut).length,
    L1: share(
      total((run) => Number(run.finished === true)),
      total((run) => Number(run.finished !== null)),
    ),
    L2: share(
      total((run) => Number(run.falseDone)),
      runs.length,
    ),
    L4: share(
      total((run) => run.content.kept),
      total((run) => run.content.total),
    ),
    L5: {
      usdPerCheckedSlide: spread(checked.map((run) => (run.turnSeconds === null ? null : run.chargeUsd / run.checked))),
      secondsPerCheckedSlide: spread(
        checked.map((run) => (run.turnSeconds === null ? null : run.turnSeconds / run.checked)),
      ),
    },
    D1: {
      ...share(
        total((run) => run.clean),
        total((run) => run.slideCount),
      ),
      measured: total((run) => run.measured),
    },
    D4: share(
      total((run) => run.looked),
      total((run) => run.slideCount),
    ),
    C1: {
      seconds: spread(runs.map((run) => run.firstSeconds)),
      missing: runs.filter((run) => run.firstSeconds === null).length,
    },
    C2: { value: total((run) => run.mismatches.length), checked: total((run) => run.comparisons.length) },
    chargeUsd: { total: total((run) => run.chargeUsd), ...spread(all.map((run) => run.chargeUsd)) },
    elapsedSeconds: spread(runs.map((run) => run.elapsedSeconds)),
  }
}

export function scoreArm(folder, briefs) {
  const runs = armRuns(folder)
    .filter((run) => briefs === undefined || briefs.includes(run.brief))
    .map(scoreRun)
  if (runs.length === 0) throw new Error(`No runs in ${folder}`)
  const byBrief = Object.fromEntries(
    [...new Set(runs.map((run) => run.brief))].map((brief) => [
      brief,
      metricsOf(runs.filter((run) => run.brief === brief)),
    ]),
  )
  return { metrics: metricsOf(runs), byBrief, runs }
}

const display = (value) => (value === null ? "n/a" : Number(value.toPrecision(5)))
const ratio = ({ numerator, denominator }) => (denominator === 0 ? "n/a" : `${numerator}/${denominator}`)
const middle = (values) => `${display(values.p50)} / ${display(values.p90)}`

export function writeScore(folder, out) {
  const scoreboard = scoreArm(folder)
  writeJson(path.join(out, "scoreboard.json"), scoreboard)
  const header =
    "| Brief | Runs | USD per run p50/p90 | L1 | L2 | L4 | L5 USD p50/p90 | L5 sec p50/p90 | D1 | D4 | C1 sec p50/p90 | C2 mismatches/claims |"
  const row = (name, m) =>
    `| ${name} | ${m.count} | ${middle(m.chargeUsd)} | ${ratio(m.L1)} | ${ratio(m.L2)} | ${ratio(m.L4)} | ${middle(m.L5.usdPerCheckedSlide)} | ${middle(m.L5.secondsPerCheckedSlide)} | ${ratio(m.D1)} | ${ratio(m.D4)} | ${middle(m.C1.seconds)} | ${m.C2.value}/${m.C2.checked} |`
  const rows = Object.entries(scoreboard.byBrief).map(([name, metrics]) => row(name, metrics))
  const markdown = [
    header,
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    row("All briefs", scoreboard.metrics),
    ...rows,
    "",
    `Ledger charges: $${display(scoreboard.metrics.chargeUsd.total)} across ${scoreboard.metrics.count} runs.`,
    `Runs the model never answered, left out of every metric: ${scoreboard.metrics.unanswered}.`,
    `First visible result missing in ${scoreboard.metrics.C1.missing} runs.`,
    "JSON includes min, median, p90, max, claim checks and the per-run results.",
    "",
  ].join("\n")
  writeFileSync(path.join(out, "scoreboard.md"), markdown)
  return markdown
}
