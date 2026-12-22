import { mkdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { exec, newMark, stopMarked } from "./exec.ts"
import { JudgeFailed, picturePrompt, type Ask, type Pick } from "./judge.ts"
import type { Runner } from "./runner.ts"
import { privateFolder } from "./scratch.ts"
import type { Task } from "./task.ts"

const askMinutes = 4

const picks: readonly Pick[] = ["A", "B", "tie"]

export const finalText = (transcript: string): string => {
  for (const line of transcript.trim().split("\n").toReversed()) {
    try {
      const parsed = JSON.parse(line) as { type?: string; result?: unknown }
      if (parsed.type === "result" && typeof parsed.result === "string") return parsed.result
    } catch {}
  }
  return ""
}

export const readPick = (text: string): { readonly pick: Pick; readonly reason: string } | undefined => {
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start < 0 || end < start) return undefined
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { pick?: unknown; reason?: unknown }
    const pick = picks.find((each) => each === parsed.pick)
    return pick === undefined ? undefined : { pick, reason: typeof parsed.reason === "string" ? parsed.reason : "" }
  } catch {
    return undefined
  }
}

const parentEnv = (): Record<string, string> =>
  Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined))

export const askWith =
  (task: Task, runner: Runner): Ask =>
  async (call, folder, budgetUsd) => {
    const scratch = privateFolder()
    const home = path.join(scratch.dir, "home")
    const state = path.join(home, ".claude")
    const tmp = path.join(scratch.dir, "tmp")
    for (const dir of [state, tmp]) mkdirSync(dir, { recursive: true, mode: 0o700 })
    const place = { workspace: folder, state, home, tmp, parent: parentEnv(), given: {} }
    const judge: Task = {
      ...task,
      prompt: task.pictureQuestion ?? picturePrompt,
      agent: {
        ...task.agent,
        model: call.model,
        tools: ["Read"],
        args: ["--max-turns", "6", "--max-budget-usd", String(budgetUsd)],
        permissions: "check",
      },
    }
    const mark = `${newMark()}:judge:`
    const transcript = path.join(folder, "transcript.jsonl")
    try {
      const ran = await exec({
        ...runner.launch(judge, place),
        cwd: folder,
        timeoutMs: askMinutes * 60_000,
        stdoutTo: transcript,
        mark,
      })
      const text = readFileSync(transcript, "utf8")
      const reading = runner.read(text)
      const cost = reading.counts.costUsd
      if (ran.timedOut) throw new JudgeFailed(`no answer in ${askMinutes} minutes`, cost)
      if (reading.void !== undefined) throw new JudgeFailed(`${reading.void.reason}: ${reading.void.detail}`, cost)
      const said = finalText(text)
      const verdict = readPick(said)
      if (verdict === undefined) throw new JudgeFailed(`no pick in the answer: ${said.slice(0, 200)}`, cost)
      return { ...verdict, costUsd: reading.counts.costUsd }
    } finally {
      runner.finish(place, false)
      scratch.release()
      await stopMarked(mark)
    }
  }
