import type { TokenRequest } from "@airdesign/catalog"
import { oauth } from "@airdesign/oauth"

import type { Answer } from "../platform/answer.js"
import { agentNameOf, readClient, registeredClientName, rotatesRefresh } from "./clients.js"
import {
  accessLifetime,
  advance,
  readApproval,
  readApprovalByCode,
  readToken,
  type Advance,
  type Issued,
} from "./grants.js"
import type { Sql } from "../platform/pool.js"
import { ownResource } from "../platform/resource.js"
import { challengeOf, hashSecret, sameSecret } from "../platform/secrets.js"

type TokenHost = {
  readonly db: Sql
  readonly own: string
  readonly now: number
}

export type Bearer =
  | {
      readonly ok: true
      readonly principal: string
      readonly grant: string
      readonly agentName: string
      readonly client: string
      readonly connected: number | undefined
    }
  | { readonly ok: false }

const verifierPattern = /^[A-Za-z0-9._~-]{43,128}$/

function failure(error: string): Answer {
  return { status: 400, body: { error } }
}

function unavailable(): Answer {
  return { status: 503, body: { error: "temporarily_unavailable" } }
}

function grantAnswer(advanced: Advance | undefined, held: string | undefined): Answer {
  if (advanced?.lost === true) return unavailable()
  if (advanced === undefined || !advanced.accepted || advanced.issued === undefined) return failure("invalid_grant")
  return issuedAnswer(advanced.issued, held)
}

function issuedAnswer(issued: Issued, held: string | undefined): Answer {
  const refresh = issued.refresh ?? held
  if (refresh === undefined) return failure("invalid_grant")
  return {
    status: 200,
    body: {
      access_token: issued.access,
      token_type: "Bearer",
      expires_in: accessLifetime / 1000,
      refresh_token: refresh,
    },
  }
}

async function exchangeCode(
  host: TokenHost,
  request: Extract<TokenRequest, { grant: "authorization_code" }>,
): Promise<Answer> {
  const { code, verifier, clientId, redirectUri, resource } = request
  const client = await readClient(host.db, clientId)
  if (client === undefined) return failure("invalid_client")
  if (!ownResource(resource, host.own)) return failure("invalid_target")
  const approval = await readApprovalByCode(host.db, code)
  if (approval === undefined) return failure("invalid_grant")
  if (approval.clientId !== clientId || approval.redirectUri !== redirectUri) return failure("invalid_grant")
  if (host.now >= approval.codeExpires) return failure("invalid_grant")
  if (!verifierPattern.test(verifier) || !sameSecret(challengeOf(verifier), approval.challenge)) {
    return failure("invalid_grant")
  }
  const advanced = await advance(
    host.db,
    approval.id,
    { command: "exchange", rotates: rotatesRefresh(client, approval.redirectUri) },
    { issue: true, now: host.now },
  )
  if (advanced !== undefined && advanced.lost !== true && !advanced.accepted && advanced.grant.code === "used") {
    const revoked = await advance(host.db, approval.id, { command: "revoke" }, { issue: false })
    if (revoked?.lost === true) return unavailable()
  }
  return grantAnswer(advanced, undefined)
}

async function refresh(host: TokenHost, request: Extract<TokenRequest, { grant: "refresh_token" }>): Promise<Answer> {
  const { secret, clientId, resource } = request
  if ((await readClient(host.db, clientId)) === undefined) return failure("invalid_client")
  if (!ownResource(resource, host.own)) return failure("invalid_target")
  const token = await readToken(host.db, secret)
  if (token === undefined || token.kind !== "refresh") return failure("invalid_grant")
  const approval = await readApproval(host.db, token.grantId)
  if (approval === undefined || approval.clientId !== clientId) return failure("invalid_grant")
  const advanced = await advance(
    host.db,
    token.grantId,
    { command: "rotate", generation: token.generation, now: host.now },
    { issue: true, now: host.now },
  )
  return grantAnswer(advanced, secret)
}

export async function tokenAnswer(host: TokenHost, request: TokenRequest): Promise<Answer> {
  if (request.grant === "authorization_code") return exchangeCode(host, request)
  return refresh(host, request)
}

export async function revokeToken(db: Sql, secret: string | undefined): Promise<Answer> {
  if (secret === undefined) return { status: 200, body: {} }
  const token = await readToken(db, secret)
  if (token === undefined) return { status: 200, body: {} }
  const revoked = await advance(db, token.grantId, { command: "revoke" }, { issue: false })
  if (revoked?.lost === true) return unavailable()
  return { status: 200, body: {} }
}

const bearerSql = `
select t.generation as used, t.kind, t.expires, g.id, g.principal, g.code, g.generation, g.revoked, g.rotates,
  g.rotated, g.redirect_uri, g.connected, c.name, c.redirect_uris
from session.oauth_token t
join session.oauth_grant g on g.id = t.grant_id
left join session.oauth_client c on c.id = g.client_id
where t.hash = $1`

type BearerRow = {
  readonly used: number
  readonly kind: "access" | "refresh"
  readonly expires: number | null
  readonly id: string
  readonly principal: string
  readonly code: "open" | "used"
  readonly generation: number
  readonly revoked: boolean
  readonly rotates: boolean
  readonly rotated: number | null
  readonly redirect_uri: string
  readonly connected: Date | null
  readonly name: string | null
  readonly redirect_uris: string[] | null
}

export async function bearerPrincipal(db: Sql, secret: string, now: number): Promise<Bearer> {
  const row = (await db.query<BearerRow>(bearerSql, [hashSecret(secret)])).rows[0]
  if (row === undefined || row.kind !== "access") return { ok: false }
  if (row.expires === null || now >= row.expires) return { ok: false }
  const grant = {
    principal: row.principal,
    code: row.code,
    generation: row.generation,
    revoked: row.revoked,
    rotates: row.rotates,
    rotated: row.rotated,
  }
  const result = oauth(grant, { command: "call", generation: row.used, now })
  if (!result.accepted) return { ok: false }
  return {
    ok: true,
    principal: result.grant.principal,
    grant: row.id,
    agentName:
      row.redirect_uris === null
        ? ""
        : agentNameOf({ name: row.name, redirectUris: row.redirect_uris }, row.redirect_uri),
    client: registeredClientName(row.name),
    connected: row.connected?.getTime(),
  }
}
