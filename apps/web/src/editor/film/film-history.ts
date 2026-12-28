import { type RefObject, useMemo } from "react"
import { airaCopy } from "@/copy/aira-copy"
import type { AiraNow, AiraRemote, Answered } from "@/aira/aira-remote"
import { type EditorClient, tellRefusal } from "../deck-session/index"
import { onceAsked } from "./once-asked"

type Kind = "undo" | "redo"
type Turned = ReturnType<EditorClient["undo"]>
type Answer = { readonly name: string; readonly runs: readonly string[]; readonly at: number }

const longestWait = 3000
const nothing: Turned = { ok: false, reason: "nothing" }

export function filmHistory(
  client: EditorClient,
  aira: Pick<AiraRemote, "takeBack"> & { readonly ready: () => Promise<Answered | undefined> },
  tell: (why: "refused" | "failed") => void,
) {
  const before = new Set<string>()
  const answers = new Map<string, readonly string[]>()
  const passed = new Map<string, { readonly at: number; readonly kept: boolean }>()
  let working = false
  let closing = false
  let turning: Promise<void> | undefined

  const standing = (runs: readonly string[]) =>
    runs.flatMap((name) => {
      const run = client.view().runs.get(name)
      return run?.undone === false ? [run.wrote] : []
    })

  function newestAnswer(): Answer | undefined {
    let newest: Answer | undefined
    for (const [name, runs] of answers) {
      const at = Math.max(0, ...standing(runs))
      if (at > Math.max(passed.get(name)?.at ?? 0, newest?.at ?? 0)) newest = { name, runs, at }
    }
    return newest
  }

  function own(kind: Kind): Turned {
    const run = client.newest(kind)?.run
    if (run !== undefined && working) return nothing
    const turned = client[kind]()
    if (!turned.ok) return turned
    for (const [name, { kept }] of passed) if (kept) passed.delete(name)
    if (run === undefined) return turned
    const together = [...answers.values()].find((runs) => runs.includes(run)) ?? []
    const more = () => together.includes(client.newest(kind)?.run ?? "")
    while (more() && client[kind]().ok);
    return turned
  }

  async function hers({ name, runs, at }: Answer) {
    const stood = standing(runs).length
    const taken = await aira.takeBack(runs).catch(() => "failed" as const)
    const stands = standing(runs).length
    if (stands === 0) return
    if (taken === "working") own("undo")
    else if (taken === "failed" || (taken === "refused" && stands === stood)) tell(taken)
    if (taken === "working" || taken === "failed" || stands < stood) return
    passed.set(name, { at, kept: taken !== "refused" })
    if (taken !== "refused") await turned("undo")
  }

  function turned(kind: Kind, pressed = Infinity): Turned | Promise<void> {
    const answer = kind === "redo" || working ? undefined : newestAnswer()
    const at = client.newest(kind)?.at
    const madeSince = kind === "undo" && at !== undefined && at > pressed
    if (answer !== undefined && (at === undefined || madeSince || at < answer.at)) return hers(answer)
    return madeSince ? nothing : own(kind)
  }

  const mayBeHers = () => {
    const mine = client.newest("undo")?.at ?? 0
    return [...client.view().runs.values()].some(({ undone, wrote }) => !undone && wrote > mine)
  }

  async function later(kind: Kind) {
    const pressed = client.view().rev
    await turning
    if (closing && kind === "undo" && mayBeHers()) {
      const now = await aira.ready()
      if (now === undefined) return tell("failed")
      heard(now)
    }
    await turned(kind, pressed)
  }

  function turn(kind: Kind): Turned {
    const waits = turning !== undefined || (closing && kind === "undo" && mayBeHers())
    const now = waits ? later(kind) : turned(kind)
    if (!(now instanceof Promise)) return now
    const held = now.finally(() => {
      if (turning === held) turning = undefined
    })
    turning = held
    return nothing
  }

  function heard({ answers: given = [], end, busy = false }: Answered) {
    const live = working || closing || end === "working" || busy
    working = end === "working"
    closing = !working && busy
    for (const runs of given) {
      const name = runs[0]!
      if (!live && !answers.has(name)) for (const run of runs) before.add(run)
      else if (answers.has(name) || runs.some((run) => !before.has(run)))
        answers.set(name, [...new Set([...(answers.get(name) ?? []), ...runs])])
    }
  }

  return {
    client: { ...client, undo: () => turn("undo"), redo: () => turn("redo") } satisfies EditorClient,
    heard,
    settled: () => turning ?? Promise.resolve(),
  }
}

export function useFilmHistory(
  client: EditorClient,
  remote: RefObject<AiraRemote | null>,
  setTalk: (now: AiraNow) => void,
) {
  return useMemo(() => {
    const history = filmHistory(
      client,
      {
        ready: () =>
          Promise.race([
            remote.current?.ready(),
            new Promise<undefined>((resolve) => setTimeout(resolve, longestWait, undefined)),
          ]),
        takeBack: async (runs) => remote.current?.takeBack(runs) ?? "failed",
      },
      (why) => tellRefusal(why === "failed" ? airaCopy.undoFailed : airaCopy.undoRefused),
    )
    const talked = onceAsked(client.deck, setTalk)
    const onNow = (now: AiraNow) => {
      history.heard(now)
      talked(now)
    }
    return { client: history.client, onNow }
  }, [client, remote, setTalk])
}
