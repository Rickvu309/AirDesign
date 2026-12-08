import { type Landed, type Refusal, type Run, refuse } from "../model/index.js"

export function guardRun(work: { readonly runs: Map<string, Run> }, landed: Landed): Refusal | undefined {
  const { author, phase } = landed
  if (phase !== undefined && (author.kind !== "agent" || author.run === undefined)) return refuse("shape")
  if (author.kind !== "agent") return undefined
  const run = author.run === undefined ? undefined : work.runs.get(author.run)
  if (phase === "start") {
    if (run !== undefined || author.run === undefined) return refuse("run-fenced")
    for (const [name, other] of work.runs)
      if (other.phase === "running" && other.agent === author.id) work.runs.set(name, { ...other, phase: "stopped" })
    work.runs.set(author.run, {
      phase: "running",
      guarded: new Set(),
      agent: author.id,
      name: author.name ?? "",
      undone: false,
      started: landed.rev,
      wrote: landed.rev,
    })
    return undefined
  }
  if (landed.runUndo?.run === author.run && run?.agent === author.id) return undefined
  return run?.phase === "running" && run.agent === author.id ? undefined : refuse("run-fenced")
}
