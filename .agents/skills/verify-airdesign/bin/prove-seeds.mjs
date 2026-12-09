import path from "node:path"
import { answerOf, editTrees } from "./prove-edits.mjs"

export const huntSeeds = 1_000

export const startSeed = (head) => Number.parseInt(head.slice(0, 7), 16) % 2 ** 31

const failedSeeds = (answer) =>
  new Map((answer?.failures ?? []).map((each) => [`${each.mix} ${String(each.seed)}`, each.rule]))

export function seedTable(runs) {
  const rules = new Set()
  const side = {}
  for (const [code, answers] of Object.entries(runs)) {
    side[code] = new Map()
    for (const answer of answers) for (const [seed, rule] of failedSeeds(answer)) side[code].set(seed, rule)
    for (const rule of side[code].values()) rules.add(rule)
  }
  const onlyOn = (one, two) => [...side[one]].filter(([seed]) => !side[two].has(seed))
  const changed = [...side.head].filter(([seed, rule]) => side.main.has(seed) && side.main.get(seed) !== rule)
  return {
    rows: [...rules].sort().map((rule) => ({
      rule,
      main: [...side.main.values()].filter((each) => each === rule).length,
      head: [...side.head.values()].filter((each) => each === rule).length,
    })),
    headOnly: onlyOn("head", "main"),
    mainOnly: onlyOn("main", "head"),
    changed,
    traces: Object.fromEntries(
      Object.entries(runs).map(([code, answers]) => [code, answers.flatMap((answer) => answer?.traces?.broken ?? [])]),
    ),
  }
}

export function readSeeds({ fixed, hunt, from, seeds }) {
  const runs = { main: [fixed.main, hunt.main], head: [fixed.head, hunt.head] }
  for (const [code, answers] of Object.entries(runs))
    for (const answer of answers)
      if (answer === undefined || answer.error !== undefined || answer.runs === undefined)
        return {
          status: "NOT RUN",
          evidence: `storm on ${code} gave no answer${answer?.error ? `: ${answer.error}` : ""}`,
        }
  const table = seedTable(runs)
  const counted = Object.values(hunt.head.runs)
    .map((run) => run.seeds)
    .join(" and ")
  const head = `fixed seeds of each tree, then a hunt of ${counted} seeds from ${String(from)} on both (pnpm storm --seeds ${String(seeds)} --from ${String(from)})`
  const rows = table.rows.map((row) => `  ${row.rule}: main ${String(row.main)}, head ${String(row.head)}`)
  const seedLine = (label, list) =>
    list.length === 0
      ? []
      : [
          `  ${label}: ${list
            .slice(0, 8)
            .map(([seed, rule]) => `${seed} (${rule})`)
            .join(", ")}${list.length > 8 ? ` and ${String(list.length - 8)} more` : ""}`,
        ]
  const traceLines =
    table.traces.head.length > 0
      ? [`  saved traces that change on head: ${table.traces.head.map((each) => `${each.id} ${each.as}`).join(", ")}`]
      : []
  const lines = [
    ...rows,
    ...seedLine("fail only on head", table.headOnly),
    ...seedLine("fixed: fail only on main", table.mainOnly),
    ...seedLine("fail another way on head", table.changed),
    ...traceLines,
  ]
  const bad = table.headOnly.length + table.changed.length + table.traces.head.length
  const fewest = Math.min(...Object.values(hunt.head.runs).map((run) => run.seeds))
  const chance = Math.round(100 * (1 - (1 - 1 / 10_000) ** fewest))
  const weak = `  weak evidence: a hunt of ${fewest.toLocaleString("en-US")} seeds a mix finds a fault 1 seed in 10,000 shows ${String(chance)}% of the time; pnpm prove --seeds --minutes 10 hunts longer`
  if (bad === 0) return { status: "PASS", evidence: [`${head}: nothing fails only on head`, ...lines, weak].join("\n") }
  const [first] = [...table.headOnly, ...table.changed]
  const [mix, seed] = (first?.[0] ?? "blocks 0").split(" ")
  return {
    status: "FAIL",
    evidence: [`${head}: ${String(bad)} fail only on head`, ...lines].join("\n"),
    rerun: first === undefined ? "pnpm storm" : `pnpm storm${mix === "blocks" ? "" : ` --mix ${mix}`} --seed ${seed}`,
  }
}

const storm = (ctx, tree, args) => {
  const out = path.join(ctx.scratch, "storm", path.basename(tree))
  return ctx.exec(["node", ["tooling/storm/storm.mjs", "--json", "--out", out, ...args]], { cwd: tree }).then(answerOf)
}

export async function seedsBox(ctx) {
  const trees = await editTrees(ctx)
  const from = ctx.from ?? startSeed(ctx.head)
  let seeds = ctx.count ?? huntSeeds
  const fixed = Object.fromEntries(
    await Promise.all(["main", "head"].map(async (code) => [code, await storm(ctx, trees[code], [])])),
  )
  const hunt = {}
  if (ctx.minutes !== undefined) {
    hunt.head = await storm(ctx, trees.head, ["--minutes", String(ctx.minutes), "--from", String(from)])
    seeds = Math.min(...Object.values(hunt.head?.runs ?? { none: { seeds: 1 } }).map((run) => run.seeds))
    hunt.main = await storm(ctx, trees.main, ["--seeds", String(seeds), "--from", String(from)])
  } else {
    const both = await Promise.all(
      ["main", "head"].map((code) => storm(ctx, trees[code], ["--seeds", String(seeds), "--from", String(from)])),
    )
    hunt.main = both[0]
    hunt.head = both[1]
  }
  return readSeeds({ fixed, hunt, from, seeds })
}
