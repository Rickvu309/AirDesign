import type { IncomingMessage, ServerResponse } from "node:http"

import {
  deckRoutes,
  formatHeader,
  mediaViewRoute,
  readableProducts,
  shareRoutes,
  templateMediaRoute,
  templateRoutes,
} from "@airdesign/catalog"

import { accountLimitsOf, type AccountLimits } from "../platform/account-limits.js"
import type { JsonHttp } from "../platform/json-route.js"
import type { Sender } from "../platform/mail.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { type PeopleOf, type Tell, deckPeople, linkDeck, shareDeck, sharedDecks, unshareDeck } from "./deck-share.js"
import { roomForCopies, roomForDeck } from "./account-room.js"
import { sendPicture } from "./picture-answer.js"
import { mailTeller } from "./share-mail.js"
import type { InviteMails } from "../platform/mail-limit.js"
import {
  getTemplate,
  listTemplates,
  makeTemplate,
  previewTemplate,
  publishTemplate,
  publishedTemplate,
  setTemplateVisibility,
  shareTemplate,
  templateOfDeck,
  templatePeople,
  unshareTemplate,
  useTemplate,
} from "./templates.js"
import type { RedactTemplate } from "./redact-template.js"
import { templateMediaBytes } from "./template-media.js"
import { mediaView } from "./media.js"

type ShareVisit = {
  readonly req: IncomingMessage
  readonly options: {
    readonly deck: Sql
    readonly originals?: OriginalStore | undefined
    readonly send: Sender
    readonly publicOrigin: string
    readonly inviteMails?: InviteMails | undefined
    readonly accountLimits?: AccountLimits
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
  readonly caller: "own-page"
  readonly path: string
  readonly serve: (visit: Visit) => Promise<void>
}

export function shareRouteList<Visit extends ShareVisit>(http: ShareHttp<Visit>): readonly Route<Visit>[] {
  const route = http.jsonRoute
  const db = (visit: Visit) => visit.options.deck
  const tell = (visit: Visit): Tell =>
    mailTeller(visit.options.send, visit.options.publicOrigin, visit.options.inviteMails)
  return [
    route(shareRoutes.people, (visit, parsed, email) => deckPeople(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.share, (visit, parsed, email) =>
      shareDeck(db(visit), parsed, email, http.people(visit), tell(visit)),
    ),
    route(shareRoutes.unshare, (visit, parsed, email) => unshareDeck(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.link, (visit, parsed, email) => linkDeck(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.shared, (visit, _parsed, email) =>
      sharedDecks(db(visit), email, readableProducts(visit.req.headers[formatHeader])),
    ),
    route(templateRoutes.get, (visit, parsed, email) => getTemplate(db(visit), parsed, email)),
    route(templateRoutes.ofDeck, (visit, parsed, email) => templateOfDeck(db(visit), parsed, email)),
    route(templateRoutes.make, (visit, parsed, email) =>
      makeTemplate(db(visit), parsed, email, {
        store: visit.options.originals,
        mint: visit.mint,
        people: http.people(visit),
        redact: http.redact(visit),
        room: (bytes) => roomForDeck(db(visit), email, accountLimitsOf(visit.options), bytes),
      }),
    ),
    route(templateRoutes.list, (visit, parsed, email) =>
      listTemplates(db(visit), parsed, email, readableProducts(visit.req.headers[formatHeader])),
    ),
    route(templateRoutes.visibility, (visit, parsed, email) =>
      setTemplateVisibility(db(visit), parsed, email, visit.options.originals, accountLimitsOf(visit.options).stored),
    ),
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
      publishTemplate(db(visit), parsed, email, http.people(visit), visit.options.originals, (bytes) =>
        roomForCopies(db(visit), email, accountLimitsOf(visit.options), bytes),
      ),
    ),
    route(templateRoutes.use, async (visit, parsed, email) => {
      const note = await http.deckLimit(visit, email)
      if (note !== undefined) return { ok: false, refusal: "rate", note }
      return useTemplate(db(visit), parsed, email, visit.options.originals, visit.mint, (bytes) =>
        roomForDeck(db(visit), email, accountLimitsOf(visit.options), bytes),
      )
    }),
    route(templateRoutes.preview, (visit, parsed, email) => previewTemplate(db(visit), parsed, email)),
    {
      method: "GET",
      caller: "own-page",
      path: templateMediaRoute.path,
      serve: async (visit) => {
        const email = await http.signedIn(visit)
        if (email === undefined) return
        const { size, ...asked } = Object.fromEntries(visit.query)
        const parsed = templateMediaRoute.read(asked)
        const viewed = size === "card" ? "card" : "full"
        sendPicture(
          visit.res,
          parsed.ok
            ? await templateMediaBytes(
                db(visit),
                parsed,
                email,
                visit.options.originals,
                accountLimitsOf(visit.options).stored,
                viewed,
              )
            : undefined,
        )
      },
    },
    {
      method: "GET",
      caller: "own-page",
      path: mediaViewRoute.path,
      serve: async (visit) => {
        const email = await http.signedIn(visit)
        if (email === undefined) return
        const { size, ...asked } = Object.fromEntries(visit.query)
        const parsed = deckRoutes.media.read(asked)
        const { stored } = accountLimitsOf(visit.options)
        sendPicture(
          visit.res,
          parsed.ok ? await mediaView(db(visit), parsed, email, visit.options.originals, stored, size) : undefined,
        )
      },
    },
    route(templateRoutes.published, (visit, parsed, email) => publishedTemplate(db(visit), parsed, email)),
  ]
}
