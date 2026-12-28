import { createHash, randomBytes } from "node:crypto"
import { Client } from "pg"
import { deckRoutes, doomRoutes } from "@airdesign/catalog"
import { orderKeyBetween } from "@airdesign/doom"
import type * as doom from "@airdesign/doom"

import { ask, postgresInfo, serve, signInByCode } from "./harness.js"
import { DeckListen, openPool, type Mail, type OriginalUpload } from "../index.js"
import type { AiraSettings } from "../aira/aira.js"
import type { PhotoService } from "../photo/photo-service.js"
import type { AccountLimits, FilmMakers } from "../platform/account-limits.js"
import { LocalOriginalStore } from "../platform/local-original-store.js"
import { startIds } from "../doom/doom-start.js"
import type { Track } from "../signals/signals.js"
import type { Tally } from "../signals/truth-tally.js"
import type { PinnedNet } from "../platform/pinned-net.js"

export type Person = { readonly email: string; readonly cookie: string }
export type Answer = Record<string, any>

export const image = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10"><text>an image only its deck may show</text></svg>',
)
export const imageSha = createHash("sha256").update(image).digest("hex")

export function words(chars: string) {
  return { chars, spans: [], paras: [{}], style: "title", resize: "height", alignV: "top" }
}

export async function sharingStack(
  options: {
    readonly mint?: () => string
    readonly draw?: doom.Draw
    readonly cpu?: () => number
    readonly track?: Track
    readonly inviteMails?: { readonly perAddress: number; readonly perDay: number }
    readonly accountLimits?: AccountLimits
    readonly aira?: AiraSettings
    readonly truth?: Tally
    readonly imageNet?: PinnedNet
    readonly logoNet?: PinnedNet
    readonly photoService?: PhotoService
    readonly films?: FilmMakers
  } = {},
) {
  const info = await postgresInfo()
  const session = openPool(info.session, "sharing-session")
  const deck = openPool(info.deck, "sharing-deck")
  const listen = new DeckListen(info.listen)
  const admin = new Client({ connectionString: info.admin })
  await admin.connect()
  const store = new LocalOriginalStore()
  const mails: Mail[] = []
  const served = await serve({
    session,
    deck,
    listen,
    originals: store,
    ...options,
    publicOrigin: "https://app.example",
    siteOrigin: "https://site.example",
    send: async (mail) => {
      mails.push(mail)
    },
  })
  const base = served.base
  let edits = 0

  const post = async (path: string, body: unknown, who: Person): Promise<Answer> => {
    const reply = await ask(base, "POST", path, body, who.cookie)
    if (reply.status !== 200) throw new Error(`${path} ${String(reply.status)} ${reply.text}`)
    return reply.json as Answer
  }

  const emailOf = (label: string) => `${label}${randomBytes(4).toString("hex")}@example.com`

  return {
    deck,
    admin,
    store,
    base,
    post,
    emailOf,
    mailsTo: (email: string) => mails.filter((mail) => mail.to === email),
    invitesTo: (emails: readonly string[]) => mails.filter((mail) => emails.includes(mail.to)),
    signIn: async (email: string): Promise<Person> => ({ email, cookie: await signInByCode(base, mails, email) }),
    person: async (label: string): Promise<Person> => {
      const email = emailOf(label)
      return { email, cookie: await signInByCode(base, mails, email) }
    },
    deckOf: async (who: Person): Promise<string> => {
      const id = `share${randomBytes(6).toString("hex")}`
      const created = await post(doomRoutes.create.path, { deck: id }, who)
      if (created.ok !== true) throw new Error(JSON.stringify(created))
      return id
    },
    edit: (who: Person, deck: string, writes: readonly doom.Write[]) =>
      post(
        doomRoutes.edit.path,
        { deck, edit: { once: `e${String(++edits)}`, author: { kind: "person", id: "tab" }, writes } },
        who,
      ),
    retitle: async (who: Person, deck: string, chars: string): Promise<Answer> => {
      const opened = await post(doomRoutes.open.path, { deck }, who)
      const base = (opened.fold?.revs?.[startIds.title]?.text as number | undefined) ?? 1
      return post(
        doomRoutes.edit.path,
        {
          deck,
          edit: {
            once: `e${String(++edits)}`,
            author: { kind: "person", id: "tab" },
            writes: [{ node: startIds.title, prop: "text", value: words(chars), base }],
          },
        },
        who,
      )
    },
    upload: async (who: Person, deck: string, bytes: Buffer = image): Promise<string> => {
      const sha256 = createHash("sha256").update(bytes).digest("hex")
      const signed = (await post(
        deckRoutes.mediaUpload.path,
        { deck, bytes: bytes.length, sha256 },
        who,
      )) as OriginalUpload & Answer
      if (signed.ok !== true) throw new Error(JSON.stringify(signed))
      store.put(signed.url, bytes, signed.headers)
      return sha256
    },
    paintImage: (who: Person, deck: string, node: string, sha256: string) =>
      post(
        doomRoutes.edit.path,
        {
          deck,
          edit: {
            once: `e${String(++edits)}`,
            author: { kind: "person", id: "tab" },
            writes: [
              { node, prop: "type", value: "shape" },
              { node, prop: "parent", value: { id: startIds.slide, at: orderKeyBetween(null, null) } },
              { node, prop: "box", value: { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false } },
              { node, prop: "fills", value: [{ kind: "image", asset: sha256, fit: "fill" }] },
            ],
          },
        },
        who,
      ),
    seedTemplate: async (deckId: string, owner: Person, name = "Quarterly review"): Promise<string> => {
      const id = `t${randomBytes(8).toString("hex")}`
      await admin.query(
        `insert into deck.template (id, deck, owner, author_name, author_handle, name, product)
        select $1, $2, email, coalesce(name, ''), handle, $4, (select product from deck.doom where id = $2)
        from session.account where email = $3`,
        [id, deckId, owner.email, name],
      )
      return id
    },
    close: async () => {
      await served.close()
      await listen.close()
      await Promise.all([session.end(), deck.end(), admin.end()])
    },
  }
}

export type SharingStack = Awaited<ReturnType<typeof sharingStack>>
