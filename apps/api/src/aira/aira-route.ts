import type { IncomingMessage, ServerResponse } from "node:http"

import { airaRoutes, countryHeader, keptHeader, readStop, requestAtHeader } from "@airdesign/catalog"

import { airaTurn, airaTurnCap, type AiraLine, type AiraSettings } from "./aira.js"
import type { Closing } from "./aira-closing.js"
import { openKeptTurns } from "./kept-turns.js"
import type { JsonHttp } from "../platform/json-route.js"
import type { Sql } from "../platform/pool.js"
import { productFor } from "../doom/doom-deck.js"
import { spendOnce } from "../doom/spend-once.js"
import type { Track } from "../signals/signals.js"

type AiraVisit = {
  readonly options: {
    readonly aira?: AiraSettings
    readonly session: Sql
    readonly deck: Sql
    readonly closing: Closing
    readonly forwardSecret?: string
    readonly track: Track
    readonly adminReads?: ((email: string) => unknown) | undefined
  }
  readonly now: () => number
  readonly mint: () => string
  readonly req: IncomingMessage
  readonly res: ServerResponse
}

function leftEarly(res: ServerResponse): AbortSignal {
  const left = new AbortController()
  const leave = (): void => {
    if (!res.writableFinished) left.abort()
  }
  if (res.destroyed) leave()
  else res.once("close", leave)
  return left.signal
}

async function streamLines(res: ServerResponse, lines: AsyncIterable<AiraLine>, kept: string): Promise<void> {
  if (!res.destroyed) {
    res.writeHead(200, {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      [keptHeader]: kept,
    })
  }
  for await (const line of lines) {
    if (!res.destroyed && !res.writableEnded) res.write(`${JSON.stringify(line)}\n`)
  }
  res.end()
}

type AiraServed<Visit> = {
  readonly method: "POST"
  readonly caller: "own-page"
  readonly path: string
  readonly cap?: number
  readonly serve: (visit: Visit) => Promise<void>
}

export function airaRouteList<Visit extends AiraVisit>(http: JsonHttp<Visit>): readonly AiraServed<Visit>[] {
  const kept = openKeptTurns()
  return [
    {
      method: "POST",
      caller: "own-page",
      path: airaRoutes.turn.path,
      cap: airaTurnCap,
      serve: async (visit) => {
        const { options, now, mint, req, res } = visit
        const signal = leftEarly(res)
        const signed = await http.signedJson(visit)
        if (signed === undefined) return
        const turn = kept.whole(signed.email, signed.raw)
        if (turn === undefined) {
          http.sendJson(res, 412, { ok: false, refusal: "after" })
          return
        }
        const answer = await airaTurn(
          {
            settings: options.aira,
            db: options.session,
            productOf: (deck) => productFor(options.deck, deck, signed.email),
            now,
            mint,
            closing: options.closing,
            track: options.track,
            admin: options.adminReads?.(signed.email) !== undefined,
          },
          signed.email,
          req.headers[countryHeader],
          turn,
          signal,
          req.headers[requestAtHeader],
        )
        if ("lines" in answer) await streamLines(res, answer.lines, kept.keep(mint(), signed.email, turn))
        else {
          if (answer.retryAfter !== undefined) res.setHeader("retry-after", answer.retryAfter)
          http.sendJson(res, answer.status, answer.body)
        }
      },
    },
    {
      method: "POST",
      caller: "own-page",
      path: airaRoutes.stop.path,
      serve: async (visit) => {
        const signed = await http.signedJson(visit)
        if (signed === undefined) return
        const { email } = signed
        const stop = readStop(signed.raw)
        if (!stop.ok) {
          http.sendJson(visit.res, 400, { ok: false, refusal: "body" })
          return
        }
        const run =
          stop.call === undefined
            ? undefined
            : await spendOnce(visit.options.deck, email, stop.call.deck, stop.call.once)
        await visit.options.closing.stop(email, stop.ask)
        http.sendJson(visit.res, 200, run === undefined ? { ok: true } : { ok: true, runId: run })
      },
    },
  ]
}
