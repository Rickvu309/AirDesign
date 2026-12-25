import { screenshotsWantedMilliseconds, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { quickMilliseconds } from "./answer-limit.js"
import type { DoomView, Followed } from "./doom-deck-types.js"
import type { DoomRemote } from "./doom-remote.js"

type Following = {
  readonly deck: DeckId
  readonly remote: Pick<DoomRemote, "since" | "screenshots">
  readonly revision: () => doom.Rev
  readonly leave: () => Promise<Followed>
  readonly resync: () => Promise<boolean>
  readonly apply: (edits: readonly unknown[]) => boolean
  readonly tell: () => void
  readonly send?: () => void
  readonly failing?: () => boolean
  readonly role?: () => "owner" | "can-edit" | "can-view" | undefined
  readonly pause?: ((ms: number, signal?: AbortSignal) => Promise<void>) | undefined
  readonly now?: () => number
}

const retryMilliseconds = 2_000

const maxRetryMilliseconds = 30_000

export const waitFor = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve()
    const finish = () => {
      clearTimeout(timer)
      signal?.removeEventListener("abort", finish)
      resolve()
    }
    const timer = setTimeout(finish, ms)
    signal?.addEventListener("abort", finish, { once: true })
  })

export function followDoom({
  deck,
  remote,
  revision,
  leave,
  resync,
  apply,
  tell,
  send,
  failing = () => false,
  role = () => undefined,
  pause = waitFor,
  now = Date.now,
}: Following) {
  let held: AbortController | undefined
  let waiting: AbortController | undefined
  let chose = false
  const askAgain = Symbol()
  let selection: Parameters<DoomRemote["since"]>[0]["selection"]
  function reportSelection(next: typeof selection): void {
    if (doom.sameValue(next, selection)) return
    selection = next
    chose = true
    waiting?.abort(askAgain)
  }

  let screenshotsUntil = 0
  const screenshotsWanted = () => now() < screenshotsUntil

  let caught = revision()

  async function follow(signal: AbortSignal): Promise<Followed> {
    let wait = false
    let retry = retryMilliseconds
    let back = new AbortController()
    const askNow = (request: AbortController | undefined) => {
      wait = false
      back.abort()
      request?.abort(askAgain)
    }
    const online = () => askNow(held)
    let asked = now()
    const seen = () => {
      if (globalThis.document?.visibilityState === "visible" && now() - asked > quickMilliseconds) askNow(waiting)
    }
    globalThis.addEventListener?.("online", online, { signal })
    globalThis.addEventListener?.("visibilitychange", seen, { signal })
    const backoff = async () => {
      wait = false
      const woken = back.signal
      await pause(retry, AbortSignal.any([signal, woken]))
      if (woken.aborted) {
        retry = retryMilliseconds
        back = new AbortController()
      } else retry = Math.min(retry * 2, maxRetryMilliseconds)
    }
    while (!signal.aborted) {
      const known = role()
      const request = new AbortController()
      held = request
      const waits = wait && !chose
      chose = false
      asked = now()
      waiting = waits ? request : undefined
      try {
        const answer = await remote.since(
          {
            deck,
            rev: revision(),
            wait: waits,
            ...(selection && { selection }),
            ...(screenshotsWanted() && { screenshots: true }),
            ...(known && { role: known }),
          },
          AbortSignal.any([signal, request.signal]),
        )
        if (signal.aborted) return "stopped"
        if (!answer.ok) {
          if (answer.refusal === "deck" || answer.refusal === "owner") return await leave()
          if (answer.refusal === "newer") return "newer"
          if (answer.refusal === "cursor") await resync()
          await backoff()
          continue
        }
        if (!apply(answer.edits) && !(await resync())) {
          await backoff()
          continue
        }
        if (!failing()) retry = retryMilliseconds
        if (!wait) caught = doom.rev(Math.max(revision(), answer.rev))
        wait = true
        if (answer.screenshots === true) {
          screenshotsUntil = now() + screenshotsWantedMilliseconds
          tell()
        }
        send?.()
      } catch {
        if (signal.aborted) return "stopped"
        if (request.signal.reason === askAgain) continue
        await backoff()
      }
    }
    return "stopped"
  }

  const reportScreenshots: DoomView["reportScreenshots"] = async (rev, screenshots) =>
    remote.screenshots === undefined ? { ok: false, refusal: "server" } : remote.screenshots({ deck, rev, screenshots })

  return {
    shown: { follow, reportSelection, screenshotsWanted, reportScreenshots, caught: () => caught },
    wake: () => held?.abort(),
  }
}

export function foldCaught(
  first: doom.Doom,
  edits: readonly unknown[],
  watch?: (run: string | undefined, read: doom.Landed, before: doom.Doom) => void,
): doom.Doom | undefined {
  let next = first
  const folded: [doom.Landed, doom.Doom][] = []
  for (const raw of edits) {
    const read = doom.readLanded(raw, next)
    if (doom.isRefusal(read)) return undefined
    if (read.rev <= next.rev) continue
    if (read.rev !== next.rev + 1) return undefined
    const result = doom.applyEdit(next, read)
    if (doom.isRefusal(result)) return undefined
    folded.push([read, next])
    next = result
  }
  for (const [read, before] of folded) watch?.(read.author.run, read, before)
  return next
}

export async function catchDoom({
  deck,
  since,
  revision,
  apply,
  resync,
}: Pick<Following, "deck" | "revision" | "apply" | "resync"> & {
  readonly since: DoomRemote["since"]
}): Promise<{ readonly ok: boolean }> {
  const answer = await since({ deck, rev: revision() })
  if (!answer.ok) return { ok: answer.refusal === "cursor" && (await resync()) }
  if (!apply(answer.edits)) return { ok: await resync() }
  while (revision() < answer.rev) {
    const more = await since({ deck, rev: revision() })
    if (!more.ok || more.edits.length === 0) return { ok: false }
    if (!apply(more.edits)) return { ok: await resync() }
  }
  return { ok: true }
}
