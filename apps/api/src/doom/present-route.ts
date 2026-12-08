import type { IncomingMessage, ServerResponse } from "node:http"

import { formatHeader, guestRoutes, presentRoutes, stampFormat } from "@airdesign/catalog"
import { mediaTypeOf } from "@airdesign/doom"

import type { JsonHttp } from "../platform/json-route.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import type { PeopleOf } from "./deck-share.js"
import { guestMedia, guestRefused, guestShow } from "./guest-deck.js"
import { presentLink, presentMedia, presentShow } from "./present-link.js"
import { pictureHeaders } from "./share-route.js"
import { countClient } from "./doom-route.js"
import type { Track } from "../signals/signals.js"

type PresentVisit = {
  readonly options: { readonly deck: Sql; readonly track: Track; readonly originals?: OriginalStore | undefined }
  readonly query: URLSearchParams
  readonly req: IncomingMessage
  readonly res: ServerResponse
  readonly body: () => Promise<unknown>
}

type Route<Visit> = {
  readonly method: "GET" | "POST"
  readonly path: string
  readonly serve: (visit: Visit) => Promise<void>
}

const unlisted = { "x-robots-tag": "noindex, nofollow" } as const

function missing(res: ServerResponse) {
  res.writeHead(404, { ...unlisted, "cache-control": "no-store" })
  res.end()
}

function sendPicture(res: ServerResponse, bytes: Uint8Array | undefined) {
  if (bytes === undefined) {
    missing(res)
    return
  }
  res.writeHead(200, {
    ...pictureHeaders,
    ...unlisted,
    "content-type": mediaTypeOf(bytes) ?? "application/octet-stream",
    "content-length": String(bytes.byteLength),
  })
  res.end(bytes)
}

export function presentRouteList<Visit extends PresentVisit>(
  http: JsonHttp<Visit> & { readonly people: (visit: Visit) => PeopleOf },
): readonly Route<Visit>[] {
  return [
    http.jsonRoute(presentRoutes.link, (visit, parsed, email) => presentLink(visit.options.deck, parsed, email)),
    {
      method: "GET",
      path: presentRoutes.fold.path,
      serve: async (visit) => {
        await visit.body()
        countClient(visit.options.track, undefined, visit.req.headers[formatHeader], "present")
        const parsed = presentRoutes.fold.read(Object.fromEntries(visit.query))
        const shown = parsed.ok ? await presentShow(visit.options.deck, parsed) : undefined
        visit.res.setHeader("x-robots-tag", unlisted["x-robots-tag"])
        visit.res.setHeader("cache-control", "no-store")
        if (shown?.ok === true) http.sendJson(visit.res, 200, stampFormat(shown))
        else http.sendJson(visit.res, 404, { ok: false, refusal: "missing" })
      },
    },
    {
      method: "GET",
      path: presentRoutes.media.path,
      serve: async (visit) => {
        await visit.body()
        const parsed = presentRoutes.media.read(Object.fromEntries(visit.query))
        sendPicture(
          visit.res,
          parsed.ok ? await presentMedia(visit.options.deck, parsed, visit.options.originals) : undefined,
        )
      },
    },
    {
      method: "GET",
      path: guestRoutes.fold.path,
      serve: async (visit) => {
        await visit.body()
        countClient(visit.options.track, undefined, visit.req.headers[formatHeader], "guest")
        const parsed = guestRoutes.fold.read(Object.fromEntries(visit.query))
        const shown = parsed.ok ? await guestShow(visit.options.deck, parsed, http.people(visit)) : guestRefused
        visit.res.setHeader("x-robots-tag", unlisted["x-robots-tag"])
        visit.res.setHeader("cache-control", "no-store")
        http.sendJson(visit.res, shown.ok ? 200 : 404, shown.ok ? stampFormat(shown) : shown)
      },
    },
    {
      method: "GET",
      path: guestRoutes.media.path,
      serve: async (visit) => {
        await visit.body()
        const parsed = guestRoutes.media.read(Object.fromEntries(visit.query))
        sendPicture(
          visit.res,
          parsed.ok ? await guestMedia(visit.options.deck, parsed, visit.options.originals) : undefined,
        )
      },
    },
  ]
}
