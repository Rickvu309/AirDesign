import type { ServerResponse } from "node:http"

import { shareRoutes, templateMediaRoute, templateRoutes } from "@airdesign/catalog"
import { mediaTypeOf } from "@airdesign/doom"

import type { JsonHttp } from "../platform/json-route.js"
import type { Sender } from "../platform/mail.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { type PeopleOf, type Tell, deckPeople, linkDeck, shareDeck, sharedDecks, unshareDeck } from "./deck-share.js"
import { mailTeller } from "./share-mail.js"
import {
  getTemplate,
  listTemplates,
  makeTemplate,
  previewTemplate,
  publishTemplate,
  publishedTemplate,
  templateMediaBytes,
  type RedactTemplate,
  setTemplateVisibility,
  shareTemplate,
  templateOfDeck,
  templatePeople,
  unshareTemplate,
  useTemplate,
} from "./templates.js"

type ShareVisit = {
  readonly options: {
    readonly deck: Sql
    readonly originals?: OriginalStore | undefined
    readonly send: Sender
    readonly publicOrigin: string
  }
  readonly mint: () => string
  readonly query: URLSearchParams
  readonly res: ServerResponse
}

type ShareHttp<Visit> = JsonHttp<Visit> & {
  readonly signedIn: (visit: Visit) => Promise<string | undefined>
  readonly people: (visit: Visit) => PeopleOf
  readonly redact: (visit: Visit) => RedactTemplate
  readonly deckLimit: (visit: Visit, email: string) => Promise<string | undefined>
}

type Route<Visit> = {
  readonly method: "GET" | "POST"
  readonly path: string
  readonly serve: (visit: Visit) => Promise<void>
}

export const pictureHeaders = {
  "cache-control": "private, max-age=31536000, immutable",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; sandbox",
} as const

export function shareRouteList<Visit extends ShareVisit>(http: ShareHttp<Visit>): readonly Route<Visit>[] {
  const route = http.jsonRoute
  const db = (visit: Visit) => visit.options.deck
  const tell = (visit: Visit): Tell => mailTeller(visit.options.send, visit.options.publicOrigin)
  return [
    route(shareRoutes.people, (visit, parsed, email) => deckPeople(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.share, (visit, parsed, email) =>
      shareDeck(db(visit), parsed, email, http.people(visit), tell(visit)),
    ),
    route(shareRoutes.unshare, (visit, parsed, email) => unshareDeck(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.link, (visit, parsed, email) => linkDeck(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.shared, (visit, _parsed, email) => sharedDecks(db(visit), email)),
    route(templateRoutes.get, (visit, parsed, email) => getTemplate(db(visit), parsed, email)),
    route(templateRoutes.ofDeck, (visit, parsed, email) => templateOfDeck(db(visit), parsed, email)),
    route(templateRoutes.make, (visit, parsed, email) =>
      makeTemplate(db(visit), parsed, email, {
        store: visit.options.originals,
        mint: visit.mint,
        people: http.people(visit),
        redact: http.redact(visit),
      }),
    ),
    route(templateRoutes.list, (visit, parsed, email) => listTemplates(db(visit), parsed, email)),
    route(templateRoutes.visibility, (visit, parsed, email) => setTemplateVisibility(db(visit), parsed, email)),
    route(templateRoutes.people, (visit, parsed, email) =>
      templatePeople(db(visit), parsed, email, http.people(visit)),
    ),
    route(templateRoutes.share, (visit, parsed, email) =>
      shareTemplate(db(visit), parsed, email, http.people(visit), tell(visit)),
    ),
    route(templateRoutes.unshare, (visit, parsed, email) =>
      unshareTemplate(db(visit), parsed, email, http.people(visit)),
    ),
    route(templateRoutes.publish, (visit, parsed, email) =>
      publishTemplate(db(visit), parsed, email, http.people(visit), visit.options.originals),
    ),
    route(templateRoutes.use, async (visit, parsed, email) => {
      const note = await http.deckLimit(visit, email)
      if (note !== undefined) return { ok: false, refusal: "rate", note }
      return useTemplate(db(visit), parsed, email, visit.options.originals, visit.mint)
    }),
    route(templateRoutes.preview, (visit, parsed, email) => previewTemplate(db(visit), parsed, email)),
    {
      method: "GET",
      path: templateMediaRoute.path,
      serve: async (visit) => {
        const email = await http.signedIn(visit)
        if (email === undefined) return
        const parsed = templateMediaRoute.read(Object.fromEntries(visit.query))
        const bytes = parsed.ok
          ? await templateMediaBytes(db(visit), parsed, email, visit.options.originals)
          : undefined
        if (bytes === undefined) {
          visit.res.writeHead(404, { "cache-control": "no-store" })
          visit.res.end()
          return
        }
        visit.res.writeHead(200, {
          ...pictureHeaders,
          "content-type": mediaTypeOf(bytes) ?? "application/octet-stream",
          "content-length": String(bytes.byteLength),
        })
        visit.res.end(bytes)
      },
    },
    route(templateRoutes.published, (visit, parsed, email) => publishedTemplate(db(visit), parsed, email)),
  ]
}
