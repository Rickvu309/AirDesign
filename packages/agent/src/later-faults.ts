import { scriptLimits } from "./budget.js"
import type { DeckHost } from "./deck-host.js"
import type { Plan } from "./execute-ops.js"
import type { OpAnswer, ScriptPool } from "./script-pool.js"
import { standInMark } from "./stand-in.js"
import { hiddenFrom, operationOf } from "./verb-fields.js"

export type Later = {
  readonly faults: readonly { readonly op: number; readonly verb: string; readonly said: string }[]
  readonly threw?: string
}

const laterShown = 8

function listOf(ops: readonly number[]): string {
  const named = ops.map(String)
  return named.length === 1 ? named[0]! : `${named.slice(0, -1).join(", ")} and ${named.at(-1)!}`
}

export function laterNote(later: Later, first: string): string {
  const groups = new Map<string, { verb: string; said: string; ops: number[] }>()
  for (const { op, verb, said } of later.faults) {
    const key = `${verb} ${said}`
    const group = groups.get(key) ?? { verb, said, ops: [] }
    group.ops.push(op)
    groups.set(key, group)
  }
  const lines = [...groups.values()].map(
    ({ verb, said, ops }) =>
      `Operation${ops.length === 1 ? "" : "s"} ${listOf(ops)} (${verb}): ${said === first ? "the same fault." : said}`,
  )
  if (later.threw !== undefined) lines.push(later.threw)
  if (lines.length === 0) return ""
  const shown = lines.slice(0, laterShown)
  const more = lines.length > shown.length ? ` And ${String(lines.length - shown.length)} more.` : ""
  return ` The same script also has: ${shown.join(" ")}${more} Fix them all before you send it again.`
}

const leansOnRefused = (fields: unknown) => {
  const text = JSON.stringify(fields) ?? ""
  return text.includes(standInMark) || text.includes('"NaN"')
}

class Unchecked extends Error {}

const unchecked = (): never => {
  throw new Unchecked()
}

function checking(host: DeckHost): DeckHost {
  return {
    ...host,
    ...(host.images === undefined ? {} : { images: unchecked }),
    ...(host.photo === undefined ? {} : { photo: { ...host.photo, bake: unchecked, shadow: unchecked } }),
    ...(host.songs === undefined ? {} : { songs: unchecked }),
    ...(host.look === undefined ? {} : { look: unchecked }),
    ...(host.traceImage === undefined ? {} : { traceImage: unchecked }),
  }
}

export async function laterFaults(
  refused: Plan,
  fresh: (host: DeckHost) => Plan,
  {
    script,
    run,
    answer: answerOp,
  }: {
    readonly script: string
    readonly run: ScriptPool["run"]
    readonly answer: (plan: Plan, verb: string, fields: unknown) => Promise<OpAnswer>
  },
): Promise<Later> {
  const first = refused.refused?.op
  const plan = Object.assign(fresh(checking(refused.host)), {
    found: new Map(refused.found),
    pictures: new Map(refused.pictures),
    source: refused.source,
  })
  const faults: { op: number; verb: string; said: string }[] = []
  const end = await run({
    account: plan.host.account,
    script,
    hidden: hiddenFrom(plan.host),
    ms: scriptLimits.ms / 2,
    operation: async (verb, fields) => {
      const account = operationOf(verb)?.deck
      const known = plan.ops + 1 === first
      if (known || (account !== undefined && account !== "none") || leansOnRefused(fields)) {
        plan.ops += 1
        return { ok: true, standIn: true }
      }
      const answer = await answerOp(plan, verb, fields).catch((thrown: unknown) => {
        if (thrown instanceof Unchecked) return undefined
        throw thrown
      })
      if (answer === undefined) {
        delete plan.refused
        return { ok: true, standIn: true }
      }
      const refusal = plan.refused
      delete plan.refused
      if (answer.ok) return answer
      if (refusal !== undefined)
        faults.push({
          op: refusal.op,
          verb: typeof refusal.answer.verb === "string" ? refusal.answer.verb : verb,
          said: refusal.said,
        })
      return { ok: true, standIn: true }
    },
  })
  return !end.ok && end.stop === "threw" && end.name === "ReferenceError"
    ? {
        faults,
        threw: `The script threw ReferenceError: ${end.message ?? ""}${end.line === undefined ? "" : ` at line ${String(end.line)}`}.`,
      }
    : { faults }
}
