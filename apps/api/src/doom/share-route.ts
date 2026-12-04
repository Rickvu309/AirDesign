import type { ServerResponse } from "node:http"

import { shareRoutes, templateRoutes } from "@airdesign/catalog"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { type PeopleOf, deckPeople, linkDeck, shareDeck, sharedDecks, unshareDeck } from "./deck-share.js"
import {
  getTemplate,
  listTemplates,
  previewTemplate,
  publishTemplate,
  publishedTemplate,
  setTemplateVisibility,
  shareTemplate,
  templatePeople,
  unshareTemplate,
  useTemplate,
} from "./templates.js"

type ShareVisit = {
  readonly options: { readonly deck: Sql; readonly originals?: OriginalStore | undefined }
  readonly mint: () => string
  readonly res: ServerResponse
  readonly body: () => Promise<Buffer | undefined>
}

type ShareHttp<Visit> = {
  readonly signedIn: (visit: Visit) => Promise<string | undefined>
  readonly answerSize: (res: ServerResponse) => void
  readonly parsedJson: (body: Buffer) => unknown
  readonly sendJson: (res: ServerResponse, status: number, body: unknown) => void
  readonly people: (visit: Visit) => PeopleOf
}

type Route<Visit> = { readonly method: "POST"; readonly path: string; readonly serve: (visit: Visit) => Promise<void> }

type Answered<Read extends (raw: unknown) => { readonly ok: boolean }> = Extract<
  ReturnType<Read>,
  { readonly ok: true }
>

export function shareRouteList<Visit extends ShareVisit>(http: ShareHttp<Visit>): readonly Route<Visit>[] {
  function route<Read extends (raw: unknown) => { readonly ok: boolean }>(
    served: { readonly path: string; readonly read: Read },
    answer: (visit: Visit, parsed: Answered<Read>, email: string) => Promise<unknown>,
  ): Route<Visit> {
    return {
      method: "POST",
      path: served.path,
      serve: async (visit) => {
        const email = await http.signedIn(visit)
        if (email === undefined) return
        const body = await visit.body()
        if (body === undefined) {
          http.answerSize(visit.res)
          return
        }
        const parsed = served.read(http.parsedJson(body))
        http.sendJson(visit.res, 200, parsed.ok ? await answer(visit, parsed as Answered<Read>, email) : parsed)
      },
    }
  }
  const db = (visit: Visit) => visit.options.deck
  return [
    route(shareRoutes.people, (visit, parsed, email) => deckPeople(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.share, (visit, parsed, email) => shareDeck(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.unshare, (visit, parsed, email) => unshareDeck(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.link, (visit, parsed, email) => linkDeck(db(visit), parsed, email, http.people(visit))),
    route(shareRoutes.shared, (visit, _parsed, email) => sharedDecks(db(visit), email)),
    route(templateRoutes.get, (visit, parsed, email) => getTemplate(db(visit), parsed, email)),
    route(templateRoutes.list, (visit, parsed, email) => listTemplates(db(visit), parsed, email)),
    route(templateRoutes.visibility, (visit, parsed, email) => setTemplateVisibility(db(visit), parsed, email)),
    route(templateRoutes.people, (visit, parsed, email) =>
      templatePeople(db(visit), parsed, email, http.people(visit)),
    ),
    route(templateRoutes.share, (visit, parsed, email) => shareTemplate(db(visit), parsed, email, http.people(visit))),
    route(templateRoutes.unshare, (visit, parsed, email) =>
      unshareTemplate(db(visit), parsed, email, http.people(visit)),
    ),
    route(templateRoutes.publish, (visit, parsed, email) =>
      publishTemplate(db(visit), parsed, email, http.people(visit), visit.options.originals),
    ),
    route(templateRoutes.use, (visit, parsed, email) =>
      useTemplate(db(visit), parsed, email, visit.options.originals, visit.mint),
    ),
    route(templateRoutes.preview, (visit, parsed, email) => previewTemplate(db(visit), parsed, email)),
    route(templateRoutes.published, (visit, parsed, email) => publishedTemplate(db(visit), parsed, email)),
  ]
}
