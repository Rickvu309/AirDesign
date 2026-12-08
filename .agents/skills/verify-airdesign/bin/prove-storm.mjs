import { readFileSync } from "node:fs"
import path from "node:path"
import { lastJson, tail } from "./prove-readers.mjs"

export const trackedFaults = (repo) => {
  try {
    return JSON.parse(readFileSync(path.join(repo, "tests/storm/faults.json"), "utf8")).tracked.length
  } catch {
    return undefined
  }
}

const stormAnswer = (output) => {
  try {
    return lastJson(output)
  } catch {
    return undefined
  }
}

const brokeTrace = { fixed: "no longer fails", other: "changed", again: "failed again" }

const rerunFor = (failures, broken) => {
  if (failures.length > 0)
    return `pnpm storm${failures[0].mix === "blocks" ? "" : ` --mix ${failures[0].mix}`} --seed ${String(failures[0].seed)}`
  return broken.length > 0 ? `pnpm storm --fault ${broken[0].id}` : undefined
}

export const readStorm = (ran, tracked) => {
  const answer = stormAnswer(ran.output)
  if (answer?.error !== undefined) return { status: "NOT RUN", evidence: `storm could not run: ${answer.error}` }
  if (!Array.isArray(answer?.failures) || !Array.isArray(answer.traces?.broken) || answer.runs === undefined)
    return {
      status: "NOT RUN",
      evidence: `storm printed no answer, exit ${String(ran.status)}: ${tail(ran.output) || "no output"}`,
    }
  const { failures } = answer
  const broken = answer.traces.broken
  if (failures.length > 0 || broken.length > 0 || ran.status !== 0) {
    const named = [
      ...failures.map(
        (each) => `${each.mix} seed ${String(each.seed)} broke ${each.rule} at step ${String(each.step)}`,
      ),
      ...broken.map((each) => `trace ${each.id} ${brokeTrace[each.as] ?? each.as}`),
    ]
    const more = named.length > 3 ? ` and ${String(named.length - 3)} more` : ""
    const evidence =
      named.length === 0 ? `storm exited ${String(ran.status)} and named no failure` : named.slice(0, 3).join(", ")
    const rerun = rerunFor(failures, broken)
    return { status: "FAIL", evidence: `${evidence}${more}`, ...(rerun === undefined ? {} : { rerun }) }
  }
  if (answer.seeds === 0) return { status: "NOT RUN", evidence: "storm ran no seeds" }
  const seeds = Object.entries(answer.runs).map(([mix, run]) => `${String(run.seeds)} ${mix}`)
  const faults = tracked === undefined ? "" : `, tracked faults failing as tracked: ${String(tracked)}`
  return {
    status: "PASS",
    evidence: `${seeds.join(" and ")} seeds, ${String(answer.traces.replayed)} saved traces replayed${faults}, 0 broke a rule`,
  }
}
