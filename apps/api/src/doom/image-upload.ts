import { randomBytes } from "node:crypto"
import type { ServerResponse } from "node:http"
import { imageReasons } from "@airdesign/agent"
import { type DeckId, imageUploadPath, imageUploadUrl } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"

import { readImage } from "../platform/image-fetch.js"
import type { OriginalStore } from "../platform/original-store.js"
import { accountLimitsOf, type AccountLimits } from "../platform/account-limits.js"
import type { Sql } from "../platform/pool.js"
import { hashSecret } from "../platform/secrets.js"
import { canEditDeck } from "./deck-access.js"
import { keepMedia } from "./media.js"

export type UploadLink =
  | { readonly ok: true; readonly url: string; readonly expires: string }
  | { readonly ok: false; readonly refusal: "owner" }

type Uploaded = { readonly status: number; readonly body: Readonly<Record<string, unknown>> }

const mintSql = `
with expired as (
  delete from deck.image_upload where expires < now()
)
insert into deck.image_upload (hash, deck, email, expires)
values ($1, $2, $3, now() + interval '15 minutes')
returning expires`

const heldSql = "select deck, email from deck.image_upload where hash = $1 and expires > now()"

const gone =
  "This upload link is unknown or has expired. Ask airdesign_execute for a new one with uploadLink({ deck })."
const lost = "You can no longer edit this deck. Ask its owner for edit access."

export const mintUploadToken = (): string => randomBytes(24).toString("base64url")

export async function imageUploadLink(
  db: Sql,
  deck: DeckId,
  email: string,
  origin: string,
  token: string = mintUploadToken(),
): Promise<UploadLink> {
  if (!(await canEditDeck(db, email, deck))) return { ok: false, refusal: "owner" }
  const minted = await db.query<{ expires: Date }>(mintSql, [hashSecret(token), deck, email])
  return { ok: true, url: imageUploadUrl(origin, token), expires: minted.rows[0]!.expires.toISOString() }
}

const refusedUpload = (status: number, refusal: string, note: string): Uploaded => ({
  status,
  body: { ok: false, refusal, note },
})

const notUsed = (reason: string) => `The file was not stored because ${reason}`

async function uploadImage(
  db: Sql,
  token: string | null,
  body: () => Promise<Uint8Array | undefined>,
  store: OriginalStore | undefined,
  stores = Number.POSITIVE_INFINITY,
): Promise<Uploaded> {
  const held =
    token === null ? undefined : (await db.query<{ deck: DeckId; email: string }>(heldSql, [hashSecret(token)])).rows[0]
  const bytes = await body()
  if (held === undefined) return refusedUpload(404, "link", gone)
  if (bytes === undefined) return refusedUpload(413, "size", notUsed(imageReasons.size))
  const image = await readImage(bytes, held.email)
  if (!image.ok)
    return refusedUpload(
      image.refusal === "busy" || image.refusal === "stopped" ? 503 : 415,
      image.refusal,
      notUsed(imageReasons[image.refusal]),
    )
  const kept = await keepMedia(db, held.deck, image.bytes, held.email, store, stores)
  if (kept.ok) {
    const fill = JSON.stringify({ image: kept.sha256 })
    return {
      status: 200,
      body: {
        ok: true,
        image: kept.sha256,
        width: image.width,
        height: image.height,
        note: `Use fill: ${fill} on a picture in airdesign_execute.`,
      },
    }
  }
  if (kept.refusal === "owner") return refusedUpload(403, "owner", lost)
  if (kept.refusal === "limit") return refusedUpload(413, "full", notUsed(imageReasons.full))
  if (kept.refusal === "busy") return refusedUpload(503, "busy", notUsed(imageReasons.busy))
  if (kept.refusal === "size") return refusedUpload(415, "size", notUsed(imageReasons.size))
  return refusedUpload(503, "store", notUsed(imageReasons.store))
}

type UploadVisit = {
  readonly options: {
    readonly deck: Sql
    readonly originals?: OriginalStore | undefined
    readonly accountLimits?: AccountLimits
  }
  readonly query: URLSearchParams
  readonly res: ServerResponse
  readonly body: () => Promise<Uint8Array | undefined>
}

export function imageUploadRoute<Visit extends UploadVisit>(
  sendJson: (res: ServerResponse, status: number, body: unknown) => void,
) {
  return {
    method: "POST" as const,
    caller: "link-or-token" as const,
    path: imageUploadPath,
    cap: limits.media,
    serve: async ({ options, query, res, body }: Visit) => {
      const uploaded = await uploadImage(
        options.deck,
        query.get("token"),
        body,
        options.originals,
        accountLimitsOf(options).stored,
      )
      sendJson(res, uploaded.status, uploaded.body)
    },
  }
}
