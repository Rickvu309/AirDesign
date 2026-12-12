import type { Shared } from "@airdesign/agent"
import { type DeckId, type ShareAsk, presentPagePath } from "@airdesign/catalog"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { type PeopleOf, type Tell, deckPeople, linkDeck, shareDeck, unshareDeck } from "./deck-share.js"
import { presentLink } from "./present-link.js"
import {
  makeTemplate,
  publishTemplate,
  setTemplateVisibility,
  shareTemplate,
  templatePeople,
  unshareTemplate,
} from "./templates.js"
import type { RedactTemplate } from "./redact-template.js"

type SharingDeps = {
  readonly db: Sql
  readonly email: string
  readonly people: PeopleOf
  readonly tell: Tell
  readonly originals: OriginalStore | undefined
  readonly mint: () => string
  readonly redact: RedactTemplate
  readonly origin: string
  readonly room?: (bytes: number) => Promise<boolean>
  readonly stores: number
  readonly copies?: (bytes: number) => Promise<boolean>
}

const known = ["deck", "owner", "missing", "limit", "field", "allowance", "pictures", "nested", "large"] as const

function shared(result: { readonly ok: boolean; readonly refusal?: string }): Shared {
  if (result.ok) {
    const { ok: _ok, ...value } = result
    return { ok: true, value }
  }
  const refusal = known.find((each) => each === result.refusal)
  return { ok: false, refusal: refusal ?? "server" }
}

export async function agentSharing(ask: ShareAsk, deps: SharingDeps): Promise<Shared> {
  const { db, email, people, tell } = deps
  const deck = ("deck" in ask ? ask.deck : undefined) as DeckId | undefined
  const template = "template" in ask ? ask.template : undefined
  switch (ask.verb) {
    case "people":
      if (template !== undefined) return shared(await templatePeople(db, { template }, email, people))
      return deck === undefined
        ? shared({ ok: false, refusal: "field" })
        : shared(await deckPeople(db, { deck }, email, people))
    case "share":
      if (template !== undefined)
        return shared(await shareTemplate(db, { template, email: ask.email }, email, people, tell))
      if (deck === undefined || ask.role === undefined) return shared({ ok: false, refusal: "field" })
      return shared(await shareDeck(db, { deck, email: ask.email, role: ask.role }, email, people, tell))
    case "unshare":
      if (template !== undefined)
        return shared(await unshareTemplate(db, { template, email: ask.email }, email, people))
      return deck === undefined
        ? shared({ ok: false, refusal: "field" })
        : shared(await unshareDeck(db, { deck, email: ask.email }, email, people))
    case "shareLink":
      return deck === undefined
        ? shared({ ok: false, refusal: "field" })
        : shared(await linkDeck(db, { deck, access: ask.access, role: ask.role }, email, people))
    case "templateAccess":
      return shared(
        await setTemplateVisibility(
          db,
          { template: ask.template, visibility: ask.visibility },
          email,
          deps.originals,
          deps.stores,
        ),
      )
    case "makeTemplate":
      return deck === undefined
        ? shared({ ok: false, refusal: "field" })
        : shared(
            await makeTemplate(db, { deck, keepImages: ask.keepImages ?? false }, email, {
              store: deps.originals,
              mint: deps.mint,
              people,
              redact: deps.redact,
              ...(deps.room === undefined ? {} : { room: deps.room }),
            }),
          )
    case "presentLink": {
      if (deck === undefined) return shared({ ok: false, refusal: "field" })
      const link = await presentLink(db, { deck, on: ask.on }, email)
      if (!link.ok) return shared(link)
      const url = link.token === null ? null : `${deps.origin}${presentPagePath(link.token)}`
      return { ok: true, value: { token: link.token, url } }
    }
    case "publishTemplate":
      return shared(
        await publishTemplate(
          db,
          {
            template: ask.template,
            name: ask.name,
            description: ask.description,
            tags: ask.tags,
            visibility: ask.visibility,
          },
          email,
          people,
          deps.originals,
          deps.copies,
        ),
      )
  }
}
