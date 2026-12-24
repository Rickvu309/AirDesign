import path from "node:path"
import { fileURLToPath } from "node:url"
import { act, reloads } from "./edit-ops.mjs"
import { scenarios } from "./edit-scenarios.mjs"
import { loadTrees } from "./edit-trees.mjs"
import { differences, outcome, reloadTab, settle, startWorld, swapServer } from "./edit-world.mjs"

const other = { main: "head", head: "main" }
const short = { main: "m", head: "h" }

export const labelOf = (pairing) =>
  pairing.kind === "roll"
    ? `${pairing.from} everywhere, then ${pairing.to} everywhere with an edit waiting`
    : `a ${short[pairing.a]}${pairing.after === pairing.a ? "" : `>${short[pairing.after]}`}, b ${short[pairing.b]}, server ${short[pairing.s]}${pairing.control ? ", no reload" : ""}`

export function pairingsFor(scenario) {
  const reloading = scenario.steps.some(([, op]) => reloads.has(op))
  const sides = ["main", "head"]
  const plain = sides.flatMap((a) =>
    sides.flatMap((b) => sides.map((s) => ({ kind: "pair", a, after: a, b, s, control: false }))),
  )
  const crossed = reloading
    ? sides.flatMap((a) =>
        sides.flatMap((b) => sides.map((s) => ({ kind: "pair", a, after: other[a], b, s, control: false }))),
      )
    : []
  const controls = reloading
    ? sides.map((code) => ({ kind: "pair", a: code, after: code, b: code, s: code, control: true }))
    : []
  const rolls = [
    { kind: "roll", from: "head", to: "main" },
    { kind: "roll", from: "main", to: "head" },
  ]
  return [...plain, ...crossed, ...controls, ...rolls]
}

const stepsOf = (scenario, pairing) =>
  pairing.control
    ? scenario.steps.flatMap(([who, op, arg]) => (reloads.has(op) ? [[who, "sync"]] : [[who, op, arg]]))
    : scenario.steps

const allHead = (pairing) =>
  pairing === undefined ||
  (pairing.kind === "pair" && [pairing.a, pairing.after, pairing.b, pairing.s].every((side) => side === "head"))

export function faultsOf(scenario, result, S, pairing) {
  if (result.threw !== undefined) return [`threw: ${result.threw}`]
  const faults = []
  for (const [name, tab] of Object.entries(result.end.tabs)) {
    if (!tab.readable) faults.push(`tab ${name} cannot read the server's deck`)
    else if (!tab.equal) faults.push(`tab ${name} differs from the server: ${tab.differ.join("; ")}`)
    if (tab.pending > 0) faults.push(`tab ${name} has ${String(tab.pending)} edits left waiting (${tab.status})`)
    if (tab.lost > 0 && tab.notices.length === 0)
      faults.push(`tab ${name} lost ${String(tab.lost)} edits and told no one`)
  }
  if (result.end.twice.length > 0) faults.push(`stored twice: ${result.end.twice.join(", ")}`)
  for (const each of scenario.expect ?? []) {
    if (each.onHead === true && !allHead(pairing)) continue
    if (each.onHeadServer === true && !(pairing === undefined || (pairing.kind === "pair" && pairing.s === "head")))
      continue
    if (
      each.onHeadTab === true &&
      !(pairing === undefined || (pairing.kind === "pair" && pairing.a === "head" && pairing.after === "head"))
    )
      continue
    const node = each.node === undefined ? undefined : result.end.fold.nodes.get(S.deck[each.node])
    const bound = S.doom.propOf(node, "bound") ?? {}
    if (each.bound !== undefined && !(each.bound in bound))
      faults.push(`${each.node} lost its ${each.bound} style link (bound ${JSON.stringify(bound)})`)
    if (each.follows !== undefined) {
      const { theme, size, values } = S.doom.deckOf(result.end.fold)
      const name = bound[each.follows]
      const wanted = name === undefined ? undefined : S.taste.variablesOf(theme, size, values)[name]
      const held = S.doom.propOf(node, each.follows)
      if (held !== wanted)
        faults.push(`${each.node} ${each.follows} is ${String(held)}, not the deck's ${String(name)} ${String(wanted)}`)
    }
    if (each.undone !== undefined && result.end.fold.runs.get(each.undone)?.undone !== true)
      faults.push(`${each.undone} is not undone`)
    if (each.shown !== undefined && result.end.fold.runs.get(each.shown)?.undone !== false)
      faults.push(`${each.shown} is not back after its redo`)
    const set = result.recoloured
    const layer = set === undefined ? undefined : result.end.fold.nodes.get(set.node)
    if (each.kept === "fills" && !S.doom.sameValue(S.doom.propOf(layer, "fills"), set?.fills))
      faults.push(`the recolour by hand was lost (fills ${JSON.stringify(S.doom.propOf(layer, "fills"))})`)
    const reshaped = result.reshaped === undefined ? undefined : result.end.fold.nodes.get(result.reshaped.node)
    if (each.kept === "box" && !S.doom.sameValue(S.doom.propOf(reshaped, "box"), result.reshaped?.box))
      faults.push(
        `the other tab's resize inside the block was lost (box ${JSON.stringify(S.doom.propOf(reshaped, "box"))})`,
      )
    const faded = result.faded === undefined ? undefined : result.end.fold.nodes.get(result.faded.node)
    if (each.kept === "opacity" && result.faded?.refused !== undefined)
      faults.push(`the opacity and its mark were refused (${String(result.faded.refused)})`)
    else if (each.kept === "opacity" && S.doom.propOf(faded, "opacity") !== result.faded?.opacity)
      faults.push(`the opacity set with its mark was lost (opacity ${String(S.doom.propOf(faded, "opacity"))})`)
    if (
      each.released === "fills" &&
      result.released === true &&
      (S.doom.propOf(layer, "hand")?.fills === true || S.doom.sameValue(S.doom.propOf(layer, "fills"), set?.fills))
    )
      faults.push(`the released recolour still holds (fills ${JSON.stringify(S.doom.propOf(layer, "fills"))})`)
    const nested = result.nested === undefined ? undefined : result.end.fold.nodes.get(result.nested.node)
    if (each.kept === "parent" && S.doom.parentOf(nested)?.id !== result.nested?.parent)
      faults.push(`the other tab's move of the title was lost (parent ${String(S.doom.parentOf(nested)?.id)})`)
    const lifted = result.lifted === undefined ? undefined : result.end.fold.nodes.get(result.lifted.node)
    if (each.back === "box" && !S.doom.sameValue(S.doom.propOf(lifted, "box"), result.lifted?.box))
      faults.push(`the undo left the card where it was nudged (box ${JSON.stringify(S.doom.propOf(lifted, "box"))})`)
    if (each.linked === true && S.blocks.blockRoots(result.end.fold).length === 0)
      faults.push("the block lost its link")
    const off = each.drawn === true ? S.numbers.numbersOff(result.end.fold).off : undefined
    if (off !== undefined) faults.push(`a label disagrees with its data: ${off}`)
    const refused = (result.log ?? []).filter((line) => line.includes("(refused:"))
    if (each.landed === true && refused.length > 0) faults.push(`a step was refused: ${refused[0]}`)
  }
  return faults
}

export async function play(trees, scenario, pairing, layers) {
  const code =
    pairing.kind === "roll" ? { a: pairing.from, after: pairing.from, b: pairing.from, s: pairing.from } : pairing
  const [a, b, s, after] = [trees[code.a], trees[code.b], trees[code.s], trees[code.after]]
  const world = await startWorld({ server: s, a, b, layers })
  world.after = { a: after, b }
  const log = []
  for (const [at, step] of stepsOf(scenario, pairing).entries()) {
    world.step = at
    const done = await act(world, step)
    log.push(`${step.join(" ")}${done?.ok === false ? ` (refused: ${done.why ?? done.reason ?? "no"})` : ""}`)
  }
  if (pairing.kind === "roll") {
    const to = trees[pairing.to]
    await settle(world)
    world.step = log.length
    await act(world, ["a", "offline"])
    await act(world, ["a", "type"])
    await world.tabs.a.deck.saved().catch(() => undefined)
    await swapServer(world, to)
    await reloadTab(world, "a", to)
    await reloadTab(world, "b", to)
    log.push(`roll to ${pairing.to} with a's typing waiting`)
  }
  await settle(world)
  return {
    log,
    end: await outcome(world),
    S: world.S,
    recoloured: world.recoloured,
    faded: world.faded,
    reshaped: world.reshaped,
    released: world.released,
    nested: world.nested,
    lifted: world.lifted,
  }
}

export async function runPairings(trees, chosen, only) {
  const rows = []
  for (const scenario of chosen) {
    for (const pairing of pairingsFor(scenario)) {
      const label = labelOf(pairing)
      if (only !== undefined && only !== label) continue
      let result
      try {
        result = await play(trees, scenario, pairing)
      } catch (error) {
        result = {
          threw: String(error?.message ?? error)
            .split("\n")[0]
            .slice(0, 300),
        }
      }
      rows.push({
        scenario: scenario.name,
        ...(scenario.older === undefined ? {} : { older: scenario.older }),
        pairing: label,
        kind: pairing.kind,
        code: pairing,
        faults: faultsOf(scenario, result, result.S, pairing),
        nodes: result.end?.nodes,
        log: result.log,
        sent: result.end?.sent,
      })
    }
  }
  return rows
}

const sameNodes = (rows, scenario, label) =>
  rows.find((row) => row.scenario === scenario && row.pairing === label)?.nodes

const refusals = [
  /^threw: tab \w+ could not open on main: /,
  /^threw: main cannot read the deck head stored$/,
  /^tab \w+ cannot read the server's deck$/,
  /^tab \w+ has \d+ edits left waiting \(set-aside\)$/,
  /^the .+ were refused \(.+\)$/,
  /^a step was refused: \w+ \w+ \(refused: .+\)$/,
]

const runsMain = (code) => code.kind === "roll" || [code.a, code.after, code.b, code.s].includes("main")

const olderFaults = { refuses: refusals, detaches: [/^the block lost its link$/] }

export const refusedByOlder = (row) =>
  row.older in olderFaults &&
  runsMain(row.code) &&
  row.faults.length > 0 &&
  row.faults.every((fault) => olderFaults[row.older].some((each) => each.test(fault)))

export function judge(rows) {
  const failed = []
  const expected = []
  const notes = []
  for (const row of rows)
    for (const fault of row.faults)
      (refusedByOlder(row) ? expected : failed).push({
        scenario: row.scenario,
        pairing: row.pairing,
        fault,
        log: row.log,
      })
  for (const scenario of [...new Set(rows.map((row) => row.scenario))]) {
    const pure = (code, control) =>
      sameNodes(rows, scenario, labelOf({ kind: "pair", a: code, after: code, b: code, s: code, control }))
    const differs = (code) => pure(code, true) !== undefined && pure(code, true) !== pure(code, false)
    if (pure("head", true) !== undefined) {
      if (differs("head") && !differs("main"))
        failed.push({
          scenario,
          pairing: labelOf({ kind: "pair", a: "head", after: "head", b: "head", s: "head", control: false }),
          fault: `the reload changes the deck on head, and on main it does not: ${differences(
            JSON.parse(pure("head", false)),
            JSON.parse(pure("head", true)),
          )
            .join("; ")
            .replaceAll("tab ", "with the reload ")
            .replaceAll("server ", "without ")}`,
          log: rows.find(
            (row) =>
              row.scenario === scenario &&
              row.code.a === "head" &&
              !row.code.control &&
              row.code.after === "head" &&
              row.code.b === "head" &&
              row.code.s === "head",
          )?.log,
        })
      else if (differs("main") && !differs("head"))
        notes.push(`fixed: ${scenario}: the reload changes the deck on main, not on head`)
      else if (differs("main")) notes.push(`also on main: ${scenario}: the reload changes the deck on main and on head`)
    }
    if (pure("head", false) !== pure("main", false))
      notes.push(`changed from main: ${scenario} ends with another deck on head`)
  }
  return { failed, ...(expected.length === 0 ? {} : { expected }), notes, runs: rows.length }
}

const flag = (args, name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const loading = loadTrees({ main: flag(args, "--main"), head: flag(args, "--head") })
  const trees = { main: { ...(await loading.main), label: "main" }, head: { ...(await loading.head), label: "head" } }
  const name = flag(args, "--scenario")
  const chosen = name === undefined ? scenarios : scenarios.filter((scenario) => scenario.name === name)
  if (chosen.length === 0) {
    process.stdout.write(
      `${JSON.stringify({ error: `no scenario ${name}; the scenarios are ${scenarios.map((each) => each.name).join(", ")}` })}\n`,
    )
    process.exit(2)
  }
  const started = Date.now()
  const rows = await runPairings(trees, chosen, flag(args, "--pairing"))
  const verdict = judge(rows)
  process.stdout.write(
    `${JSON.stringify({ ...verdict, scenarios: chosen.length, seconds: (Date.now() - started) / 1000 })}\n`,
  )
  process.exit(0)
}
