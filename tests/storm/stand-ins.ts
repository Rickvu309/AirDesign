import type * as doom from "@airdesign/doom"
import type { DoomRemote, DoomStorage } from "@airdesign/live"
import { FailedAnswer } from "@airdesign/live/testing"
import { faults, type Schedule } from "./schedule.js"

export type Line = {
  readonly name: string
  readonly online: () => boolean
  readonly alive: () => boolean
  readonly held: (change: number) => void
  readonly serverRev: () => number
}

type Saved = NonNullable<Awaited<ReturnType<DoomStorage["read"]>>>
type Changed = Parameters<DoomStorage["write"]>[0]

export type Device = DoomStorage & { flush(): void; crash(): void }

const refused = (refusal: "cursor" | "session") => ({ ok: false, refusal }) as const

function brief(result: unknown): string {
  const value = result as { ok: boolean; rev?: number; refusal?: string; refused?: string; edits?: unknown[] }
  if (!value.ok) return `refused ${value.refusal ?? ""}${value.refused === undefined ? "" : ` ${value.refused}`}`
  return `ok rev ${String(value.rev)}${value.edits === undefined ? "" : ` +${String(value.edits.length)}`}`
}

export function wireTo(schedule: Schedule, server: DoomRemote, line: Line): DoomRemote {
  let sent = 0
  function request<Body extends object, Answer>(
    method: "create" | "open" | "edit" | "since" | "run",
    serve: (body: Body, signal?: AbortSignal) => Promise<Answer>,
  ) {
    return (body: Body, signal?: AbortSignal) =>
      new Promise<Answer>((resolve, reject) => {
        if (!line.alive()) return
        const what = body as { readonly edit?: doom.Edit; readonly rev?: number; readonly wait?: boolean }
        const tag = `${line.name} ${method}#${String((sent += 1))}${what.edit === undefined ? "" : `(${what.edit.once})`}${what.rev === undefined ? "" : `(rev ${String(what.rev)})`}`
        let done = false
        const settle = (answer: () => void) => {
          if (done) return
          done = true
          answer()
        }
        const cut = new AbortController()
        if (signal !== undefined) {
          const abort = () => {
            cut.abort()
            settle(() => reject(new DOMException("The request was aborted", "AbortError")))
          }
          if (signal.aborted) return abort()
          signal.addEventListener("abort", abort, { once: true })
        }
        if (!line.online()) {
          schedule.enqueue(`${tag} offline`, () => settle(() => reject(new TypeError("Failed to fetch"))))
          return
        }
        const answer = (label: string, deliver: () => void) =>
          schedule.enqueue(`${tag} ${label}`, () => {
            if (line.alive()) settle(deliver)
          })
        schedule.enqueue(`${tag} send`, () => {
          if (schedule.fault(faults.loseRequest)) {
            schedule.count("lost-request")
            return answer("lost request", () => reject(new TypeError("Failed to fetch")))
          }
          if (schedule.fault(faults.serverError)) {
            schedule.count("server-error")
            return answer("500", () => reject(new FailedAnswer("AirDesign did not answer: 500", 500)))
          }
          if (method === "since" && schedule.fault(faults.cursor) && (what.rev ?? 0) > line.serverRev()) {
            schedule.count("cursor")
            return answer("cursor", () => resolve(refused("cursor") as Answer))
          }
          if (method === "since" && schedule.fault(faults.session)) {
            schedule.count("session")
            return answer("session", () => resolve(refused("session") as Answer))
          }
          const held = method === "since" && what.wait === true
          if (held) line.held(1)
          serve(body, cut.signal).then(
            (result) => {
              if (held) line.held(-1)
              answer(`answer ${brief(result)}`, () => {
                if (line.online() && !schedule.fault(faults.loseAnswer)) return resolve(result)
                schedule.count("lost-answer")
                reject(new TypeError("Failed to fetch"))
              })
            },
            (error: unknown) => {
              if (held) line.held(-1)
              answer("error", () => reject(error))
            },
          )
        })
      })
  }
  const run = server.run
  return {
    create: request("create", server.create),
    open: request("open", server.open),
    edit: request("edit", server.edit),
    since: request("since", server.since),
    ...(run === undefined ? {} : { run: request("run", run) }),
  }
}

export function deviceOf(schedule: Schedule, name: string): Device {
  let committed: Saved | undefined
  let generation = 0
  const waiting: { readonly changed: Changed; readonly done: () => void }[] = []
  const queueOf = (saved: Saved | undefined) => (saved?.queue ?? []).map((queued) => queued.edit.once).join(",")
  const commit = () => {
    const head = waiting.shift()
    if (head === undefined) return
    const { fold, queue, role } = head.changed
    const next = fold ?? committed?.fold
    const kept = role ?? committed?.role
    committed = {
      ...(next === undefined ? {} : { fold: next }),
      queue: queue ?? committed?.queue ?? [],
      ...(kept === undefined ? {} : { role: kept }),
    }
    schedule.note(
      `    ${name} kept [${queueOf(committed)}] fold ${String(committed.fold?.rev)}${fold === undefined ? "" : " (fold written)"}`,
    )
    head.done()
  }
  return {
    read: async () => {
      schedule.note(`    ${name} read [${queueOf(committed)}] fold ${String(committed?.fold?.rev)}`)
      return committed
    },
    write: (changed) =>
      new Promise<void>((done) => {
        waiting.push({ changed, done })
        const at = generation
        schedule.enqueue(`${name} store`, () => {
          if (at === generation) commit()
        })
      }),
    drop: async () => {
      committed = undefined
    },
    flush: () => {
      while (waiting.length > 0) commit()
    },
    crash: () => {
      waiting.length = 0
      generation += 1
    },
  }
}
