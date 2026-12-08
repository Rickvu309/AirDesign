import type { Primary } from "./task.ts"
import {
  costs,
  leastRuns,
  type Cost,
  type GroupTally,
  type Metric,
  type Spread,
  type Tally,
  type Test,
} from "./tally.ts"

const names: Record<Primary, string> = {
  passed: "pass rate",
  turns: "turns",
  requests: "model requests",
  toolCalls: "tool calls",
  toolErrors: "tool errors",
  denials: "permission denials",
  tokensIn: "tokens in",
  tokensOut: "tokens out",
  seconds: "seconds",
  costUsd: "cost usd",
  score: "judge score",
}

const number = (metric: Metric, value: number): string => {
  if (!Number.isFinite(value)) return value > 0 ? "+inf" : "-inf"
  if (metric === "costUsd") return value.toFixed(4)
  if (Math.abs(value) >= 10_000) return `${(value / 1000).toFixed(1)}k`
  return String(Math.round(value * 10) / 10)
}

const signed = (text: string) => (text.startsWith("-") || text === "0" ? text : `+${text}`)

const spread = (metric: Metric, value: Spread | undefined): string =>
  value === undefined
    ? "-"
    : `${number(metric, value.median)} (${number(metric, value.min)}-${number(metric, value.max)})`

const pad = (cells: readonly string[], widths: readonly number[]) =>
  cells
    .map((cell, at) => cell.padEnd(widths[at] ?? 0))
    .join("  ")
    .trimEnd()

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

const voidLine = (groups: readonly GroupTally[]): string | undefined => {
  const counts: Record<string, number> = {}
  for (const group of groups)
    for (const [reason, count] of Object.entries(group.voids)) counts[reason] = (counts[reason] ?? 0) + (count ?? 0)
  const total = Object.values(counts).reduce((sum, each) => sum + each, 0)
  if (total === 0) return undefined
  return `${plural(total, "void run")} set aside and rerun (${Object.entries(counts)
    .map(([reason, count]) => `${reason} ${count}`)
    .join(", ")})`
}

const toolsLine = (group: GroupTally): string => {
  const entries = Object.entries(group.tools).toSorted((a, b) => b[1] - a[1])
  return `${group.label}: ${entries.length === 0 ? "none" : entries.map(([name, count]) => `${name} ${count}`).join(", ")}`
}

const points = (value: number) => signed(String(Math.round(value * 100)))

const p = (value: number) => (value < 0.001 ? "<0.001" : value.toFixed(3))

const testLine = (tally: Tally, test: Test): string => {
  const base = tally.groups.find((group) => group.label === test.base)
  const other = tally.groups.find((group) => group.label === test.other)
  const tail = `p ${p(test.p)}, adjusted ${p(test.adjusted)}${test.differs ? ", differs" : ""}`
  if (test.metric === "passed")
    return `  pass rate: ${test.base} ${base?.passed}/${base?.finished}, ${test.other} ${other?.passed}/${other?.finished}; ${points(test.change.estimate)} points (95% CI ${points(test.change.low)} to ${points(test.change.high)}); ${tail}`
  const metric = test.metric
  const median = (group: GroupTally | undefined) =>
    (metric === "score" ? group?.score?.median : group?.spreads[metric]?.median) ?? 0
  const percent =
    test.percent === null
      ? ""
      : `, ${signed(String(Math.round(test.percent.estimate)))}% (${signed(number("turns", Math.round(test.percent.low)))}% to ${signed(number("turns", Math.round(test.percent.high)))}%)`
  return `  ${names[metric]}: median ${test.base} ${number(metric, median(base))}, ${test.other} ${number(metric, median(other))}; shift ${signed(number(metric, test.change.estimate))} (95% CI ${signed(number(metric, test.change.low))} to ${signed(number(metric, test.change.high))})${percent}; ${tail}`
}

const verdicts = (tally: Tally): string[] => {
  const pairs = [...new Set([...tally.tests, ...tally.skipped].map((each) => each.other))]
  return pairs.flatMap((other) => {
    const tests = tally.tests.filter((each) => each.other === other)
    const skipped = tally.skipped.filter((each) => each.other === other)
    const base = tests[0]?.base ?? skipped[0]?.base ?? ""
    const lines = skipped.map(
      (each) =>
        `no verdict on ${names[each.metric]}: ${each.metric === "passed" ? "finished" : each.metric === "score" ? "scored" : "passed"} runs ${each.base} ${each.sizes[0]}, ${each.other} ${each.sizes[1]}; a test needs ${leastRuns} per arm.`,
    )
    const differs = tests.filter((each) => each.differs)
    const listed = differs
      .map((each) =>
        each.metric === "passed"
          ? `pass rate ${points(each.change.estimate)} points`
          : `${names[each.metric]} ${each.percent === null ? signed(number(each.metric, each.change.estimate)) : `${signed(String(Math.round(each.percent.estimate)))}%`}`,
      )
      .map((text, at) => `${text} (adjusted p ${p(differs[at]!.adjusted)})`)
      .join(", ")
    const lowest = Math.min(...tests.map((each) => each.adjusted))
    if (tally.kind === "noise") {
      if (differs.length > 0)
        lines.push(
          `${other} vs ${base}: one setup differs from itself in ${listed}; something other than the setup changes between runs.`,
        )
      else if (tests.length > 0)
        lines.push(`${other} vs ${base}: no difference, as expected for one setup against itself.`)
      return lines
    }
    if (differs.length > 0) lines.push(`verdict: ${other} differs from ${base} in ${listed}.`)
    else if (tests.length > 0)
      lines.push(
        `verdict: no difference shown in ${tests.map((each) => names[each.metric]).join(", ")} (lowest adjusted p ${p(lowest)}). This is not proof they are equal; the README says what each run count can find.`,
      )
    return lines
  })
}

const rows = (
  label: string,
  groups: readonly GroupTally[],
  pick: (group: GroupTally) => Readonly<Partial<Record<Cost, Spread>>>,
  primary: Primary | null,
): string[][] => {
  const present = costs.filter((metric) => groups.some((group) => pick(group)[metric] !== undefined))
  if (present.length === 0) return []
  return [
    [label],
    ...present.map((metric) => [
      `  ${names[metric]}${metric === primary ? " (primary)" : ""}`,
      ...groups.map((group) => spread(metric, pick(group)[metric])),
    ]),
  ]
}

export const formatTally = (tally: Tally, folder: string, command: string): string => {
  const groups = tally.groups
  const base = groups[0]
  const title =
    tally.kind === "noise"
      ? `trial noise: ${base?.arm ?? ""} against itself, ${base?.planned ?? 0} runs per half`
      : `trial: ${groups.map((group) => group.label).join(" vs ")}, ${base?.planned ?? 0} runs each`
  const header = ["", ...groups.map((group) => group.label)]
  const table: string[][] = [
    header,
    ["finished", ...groups.map((group) => String(group.finished))],
    ["passed", ...groups.map((group) => String(group.passed))],
    ["failed", ...groups.map((group) => String(group.failed))],
    ["cut off", ...groups.map((group) => String(group.cut))],
    ...rows("passed runs, median (range)", groups, (group) => group.spreads, tally.primary),
    ...rows("failed and cut-off runs, median (range), apart", groups, (group) => group.others, null),
    ...(groups.some((group) => group.score !== undefined)
      ? [
          [
            `judge score${tally.primary === "score" ? " (primary)" : ""}, all finished runs`,
            ...groups.map((group) => spread("score", group.score)),
          ],
        ]
      : []),
  ]
  const widths = header.map((_, at) =>
    Math.max(...table.filter((row) => row.length > 1).map((row) => row[at]?.length ?? 0)),
  )
  const family = tally.tests.length
  const missing =
    tally.missing.length === 0
      ? []
      : [`missing ${plural(tally.missing.length, "run")} (${tally.missing.join(", ")}); finish them with: ${command}`]
  const primary =
    tally.primary === null
      ? "primary metric: none declared, so pass rate and every metric are tested and Holm-corrected together"
      : `primary metric: ${names[tally.primary]}${tally.primary === "passed" || tally.primary === "score" ? "" : " (passed runs only)"}`
  return [
    title,
    `folder: ${folder}`,
    primary,
    ...[voidLine(groups)].filter((line): line is string => line !== undefined),
    "",
    ...table.map((row) => (row.length === 1 ? row[0]! : pad(row, widths))),
    "",
    `tools: ${groups.map(toolsLine).join(" | ")}`,
    ...(family === 0
      ? []
      : [
          `tests (Fisher's exact for pass rate, exact rank-sum for metrics; Holm-adjusted over ${plural(family, "test")}; differs at adjusted p <= 0.05):`,
          ...tally.tests.map((each) => testLine(tally, each)),
        ]),
    ...verdicts(tally),
    ...(tally.described.length === 0
      ? []
      : [`not tested, shown to describe the runs only: ${tally.described.map((metric) => names[metric]).join(", ")}.`]),
    ...missing,
  ].join("\n")
}
