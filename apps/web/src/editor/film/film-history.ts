import { type RefObject, useMemo } from "react"
import { airaCopy } from "@/copy/aira-copy"
import type { AiraNow, AiraRemote, Answered } from "@/aira/aira-remote"
import { type EditorClient, tellRefusal } from "../deck-session/index"
import { onceAsked } from "./once-asked"

type Kind = "undo" | "redo"
type Turned = ReturnType<EditorClient["undo"]>
type Answer = { readonly name: string; readonly runs: readonly string[]; readonly at: number }

type Press = { readonly time: number; readonly at: number }
type Options = { readonly now?: () => number; readonly wait?: number; readonly online?: () => boolean }

const longestWait = 3000
const told = { failed: airaCopy.undoFailed, refused: airaCopy.undoRefused, away: airaCopy.undoAway } as const
const nothing: Turned = { ok: false, reason: "nothing" }

export function filmHistory(
  client: EditorClient,
  aira: Pick<AiraRemote, "takeBack"> & { readonly ready: () => Promise<Answered | undefined> },
  tell: (why: "refused" | "failed" | "away") => void,
  { now: clock = Date.now, wait = longestWait, online = () => navigator.onLine }: Options = {},
) {
  const before = new Set<string>()
  const answers = new Map<string, readonly string[]>()
  const passed = new Map<string, { readonly at: number; readonly kept: boolean }>()
  let working = false
  let closing = false
  let turning: { readonly since: number; readonly done: Promise<void> } | undefined
  let hanging = 0
  let cut = false
  let toldAway = false
  let broughtBack: { readonly made: number; readonly time: number } | undefined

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

  function away() {
    if (!online()) return true
    const { kind } = client.status()
    if (kind === "saved" || kind === "set-aside") cut = false
    if (kind === "saved" && hanging === 0) toldAway = false
    return hanging > 0 || cut || kind === "offline" || kind === "failing"
  }

  function madeSince(time: number) {
    const made = client.newest("undo")?.made ?? 0
    return (made === broughtBack?.made ? broughtBack.time : made) > time
  }

  function tellAway() {
    tell("away")
    if (toldAway) return
    toldAway = true
    const stop = client.subscribe(() => {
      away()
      if (!toldAway) stop()
    })
  }

  function ownOnly({ time }: Press, skips: boolean): Turned {
    const hersToo = client.newest("undo")?.run !== undefined
    const turned = madeSince(time) ? nothing : own("undo")
    if (skips && (!turned.ok || (!toldAway && !hersToo))) tellAway()
    return turned
  }

  function insteadOfHers(pressed: Press) {
    ownOnly(pressed, true)
    cut = true
  }

  async function takenInTime(runs: readonly string[]) {
    const taking = aira.takeBack(runs).catch(() => "failed" as const)
    hanging += 1
    const settled = taking.finally(() => (hanging -= 1))
    return Promise.race([settled, new Promise<"slow">((resolve) => setTimeout(resolve, wait, "slow"))])
  }

  async function hers({ name, runs, at }: Answer, pressed: Press) {
    const stood = standing(runs).length
    const taken = await takenInTime(runs)
    const stands = standing(runs).length
    if (stands === 0) return
    if (taken === "slow") return tellAway()
    if (taken === "failed" && stands === stood) return insteadOfHers(pressed)
    if (taken === "working" && !madeSince(pressed.time)) own("undo")
    if (taken === "failed" || (taken === "refused" && stands === stood)) tell(taken)
    if (taken === "working" || taken === "failed" || stands < stood) return
    passed.set(name, { at, kept: taken !== "refused" })
    if (taken !== "refused") await turned("undo", pressed)
  }

  function redo({ time }: Press) {
    const turned = own("redo")
    const made = client.newest("undo")?.made
    if (turned.ok && made !== undefined) broughtBack = { made, time }
    return turned
  }

  function turned(kind: Kind, pressed: Press): Turned | Promise<void> {
    if (kind === "redo") return redo(pressed)
    const answer = working ? undefined : newestAnswer()
    const at = client.newest(kind)?.at ?? 0
    const hersFirst = answer !== undefined && (madeSince(pressed.time) ? pressed.at : at) < answer.at
    if (hersFirst && !away()) return hers(answer, pressed)
    return ownOnly(pressed, hersFirst || (closing && mayBeHers() && away()))
  }

  const mayBeHers = () => {
    const mine = client.newest("undo")?.at ?? 0
    return [...client.view().runs.values()].some(({ undone, wrote }) => !undone && wrote > mine)
  }

  async function later(kind: Kind, pressed: Press) {
    await turning?.done
    if (closing && kind === "undo" && mayBeHers()) {
      const now = await aira.ready()
      if (now === undefined) return insteadOfHers(pressed)
      heard(now)
    }
    await turned(kind, pressed)
  }

  function turn(kind: Kind): Turned {
    const newest = client.newest(kind)
    const pressed = { time: clock(), at: newest?.at ?? 0 }
    if (kind === "undo" && turning !== undefined && newest?.run === undefined && madeSince(turning.since))
      return own(kind)
    const waits = turning !== undefined || (closing && kind === "undo" && mayBeHers() && !away())
    const now = waits ? later(kind, pressed) : turned(kind, pressed)
    if (!(now instanceof Promise)) return now
    const held = {
      since: turning?.since ?? pressed.time,
      done: now.finally(() => {
        if (turning === held) turning = undefined
      }),
    }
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
    settled: () => turning?.done ?? Promise.resolve(),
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
            remote.current?.ready().catch(() => undefined),
            new Promise<undefined>((resolve) => setTimeout(resolve, longestWait, undefined)),
          ]),
        takeBack: async (runs) => remote.current?.takeBack(runs) ?? "failed",
      },
      (why) => tellRefusal(told[why]),
    )
    const talked = onceAsked(client.deck, setTalk)
    const onNow = (now: AiraNow) => {
      history.heard(now)
      talked(now)
    }
    return { client: history.client, onNow }
  }, [client, remote, setTalk])
}
