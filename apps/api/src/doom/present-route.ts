import type { IncomingMessage, ServerResponse } from "node:http"

import { formatHeader, guestRoutes, presentRoutes, stampFormat } from "@airdesign/catalog"

import type { FontSource } from "../platform/font-source.js"
import type { JsonHttp } from "../platform/json-route.js"
import { type AccountLimits, accountLimitsOf } from "../platform/account-limits.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import type { PeopleOf } from "./deck-share.js"
import type { DeckScreenshots } from "./deck-screenshots.js"
import { guestCard, guestCardPicture } from "./guest-card.js"
import { guestMedia, guestRefused, guestShow } from "./guest-deck.js"
import { presentLink, presentMedia, presentShow } from "./present-link.js"
import { sendPicture } from "./picture-answer.js"
import type { CountClient } from "./older-clients.js"

type PresentVisit = {
  readonly options: {
    readonly deck: Sql
    readonly countClient: CountClient
    readonly originals?: OriginalStore | undefined
    readonly accountLimits?: AccountLimits
    readonly screenshots: Pick<DeckScreenshots, "pictures">
    readonly fonts: FontSource
  }
  readonly query: URLSearchParams
  readonly req: IncomingMessage
  readonly res: ServerResponse
  readonly body: () => Promise<unknown>
}

type Route<Visit> = {
  readonly method: "GET" | "POST"
  readonly caller: "own-page" | "link-or-token"
  readonly path: string
  readonly serve: (visit: Visit) => Promise<void>
}

const drawingOf = ({ options }: PresentVisit) => ({
  db: options.deck,
  pictures: options.screenshots.pictures,
  fonts: options.fonts,
  originals: options.originals,
  stores: accountLimitsOf(options).stored,
})

const unlisted = { "x-robots-tag": "noindex, nofollow" } as const

export function presentRouteList<Visit extends PresentVisit>(
  http: JsonHttp<Visit> & { readonly people: (visit: Visit) => PeopleOf },
): readonly Route<Visit>[] {
  return [
    http.jsonRoute(presentRoutes.link, (visit, parsed, email) => presentLink(visit.options.deck, parsed, email)),
    {
      method: "GET",
      caller: "link-or-token",
      path: presentRoutes.fold.path,
      serve: async (visit) => {
        await visit.body()
        visit.options.countClient(undefined, visit.req.headers[formatHeader], "present")
        const parsed = presentRoutes.fold.read(Object.fromEntries(visit.query))
        const shown = parsed.ok ? await presentShow(visit.options.deck, parsed) : undefined
        visit.res.setHeader("x-robots-tag", unlisted["x-robots-tag"])
        visit.res.setHeader("cache-control", "no-store")
        if (shown?.ok === true) http.sendJson(visit.res, 200, stampFormat(shown))
        else
          http.sendJson(visit.res, 404, {
            ok: false,
            refusal: shown?.ok === false && shown.refusal === "large" ? "large" : "missing",
          })
      },
    },
    {
      method: "GET",
      caller: "link-or-token",
      path: presentRoutes.media.path,
      serve: async (visit) => {
        await visit.body()
        const parsed = presentRoutes.media.read(Object.fromEntries(visit.query))
        sendPicture(
          visit.res,
          parsed.ok
            ? await presentMedia(
                visit.options.deck,
                parsed,
                visit.options.originals,
                accountLimitsOf(visit.options).stored,
              )
            : undefined,
          unlisted,
        )
      },
    },
    {
      method: "GET",
      caller: "link-or-token",
      path: guestRoutes.fold.path,
      serve: async (visit) => {
        await visit.body()
        visit.options.countClient(undefined, visit.req.headers[formatHeader], "guest")
        const parsed = guestRoutes.fold.read(Object.fromEntries(visit.query))
        const shown = parsed.ok ? await guestShow(visit.options.deck, parsed, http.people(visit)) : guestRefused
        visit.res.setHeader("x-robots-tag", unlisted["x-robots-tag"])
        visit.res.setHeader("cache-control", "no-store")
        http.sendJson(visit.res, shown.ok ? 200 : 404, shown.ok ? stampFormat(shown) : shown)
      },
    },
    {
      method: "GET",
      caller: "link-or-token",
      path: guestRoutes.media.path,
      serve: async (visit) => {
        await visit.body()
        const parsed = guestRoutes.media.read(Object.fromEntries(visit.query))
        sendPicture(
          visit.res,
          parsed.ok
            ? await guestMedia(
                visit.options.deck,
                parsed,
                visit.options.originals,
                accountLimitsOf(visit.options).stored,
              )
            : undefined,
          unlisted,
        )
      },
    },
    {
      method: "GET",
      caller: "link-or-token",
      path: guestRoutes.card.path,
      serve: async (visit) => {
        await visit.body()
        const parsed = guestRoutes.card.read(Object.fromEntries(visit.query))
        const card = parsed.ok ? await guestCard(drawingOf(visit), parsed.deck) : guestRefused
        visit.res.setHeader("x-robots-tag", unlisted["x-robots-tag"])
        visit.res.setHeader("cache-control", "no-store")
        http.sendJson(visit.res, card.ok ? 200 : 404, card)
      },
    },
    {
      method: "GET",
      caller: "link-or-token",
      path: guestRoutes.cardPicture.path,
      serve: async (visit) => {
        await visit.body()
        const parsed = guestRoutes.cardPicture.read(Object.fromEntries(visit.query))
        sendPicture(visit.res, parsed.ok ? await guestCardPicture(drawingOf(visit), parsed.deck) : undefined, {
          ...unlisted,
          "cache-control": "private, max-age=300",
        })
      },
    },
  ]
}
