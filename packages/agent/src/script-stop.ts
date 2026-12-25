import { told, type Answer } from "./answer.js"
import { scriptLimits } from "./budget.js"
import type { Plan } from "./execute-ops.js"
import { laterNote, type Later } from "./later-faults.js"
import type { ScriptEnd } from "./script-pool.js"
import { otherJoin, slipNote } from "./script-slip.js"

function at(line: number | undefined): string {
  return line === undefined ? "" : ` at line ${String(line)}`
}

export function stopped(
  plan: Pick<Plan, "ops" | "refused">,
  end: Extract<ScriptEnd, { ok: false }>,
  script: string,
  later: Later = { faults: [] },
): Answer {
  if (end.stop === "busy")
    return told(false, {
      ok: false,
      refusal: "busy",
      note: "Your account's script queue is busy. Wait for an execute call to finish, then try again.",
    })
  const logs = end.logs.length === 0 ? {} : { logs: end.logs }
  const line = end.line === undefined ? {} : { line: end.line }
  const reached = plan.ops === 0 ? "" : `, after ${String(plan.ops)} operations`
  if (end.stop === "time")
    return told(false, {
      ok: false,
      refusal: "script",
      note:
        end.working === undefined
          ? `Nothing landed. The script ran past ${String(scriptLimits.ms / 1000)} seconds${reached} and was stopped. Look for a loop that never ends.`
          : `Nothing landed. The script ran past ${String(scriptLimits.ms / 1000)} seconds${reached}, while ${end.working} was still working, and was stopped. ${end.slowest === undefined ? "Name fewer targets or make a smaller change" : `Its slowest part so far was ${end.slowest}: draw it with fewer points`}, and send the rest in another call.`,
      ...logs,
    })
  if (end.stop === "crash")
    return told(false, {
      ok: false,
      refusal: "script",
      note: `Nothing landed. The script stopped the sandbox${reached}, most likely by using more than ${String(scriptLimits.memory / 1024 / 1024)} MB.`,
      ...logs,
    })
  const refusal = plan.refused
  if (refusal !== undefined && end.message === String(refusal.answer.note)) {
    const verb = typeof refusal.answer.verb === "string" ? refusal.answer.verb : undefined
    const note =
      verb === undefined ? refusal.said : `Operation ${String(refusal.op)} (${verb})${at(end.line)}: ${refusal.said}`
    return told(false, {
      ...refusal.answer,
      ...line,
      note: `Nothing landed. ${note}${laterNote(later, refusal.said)}${otherJoin(script)}`,
      ...logs,
    })
  }
  return told(false, {
    ok: false,
    refusal: "script",
    ...line,
    note: `Nothing landed. ${slipNote(script, end.name ?? "Error", end.message ?? "", end.line)}`,
    ...logs,
  })
}
