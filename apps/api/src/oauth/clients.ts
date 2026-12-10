import { randomUUID } from "node:crypto"

import { readClientMetadata } from "@airdesign/catalog"

import type { Answer } from "../platform/answer.js"
import { type Sql, withLock } from "../platform/pool.js"
import { readUrl } from "../platform/resource.js"

export type Client = {
  readonly id: string
  readonly name: string | null
  readonly redirectUris: readonly string[]
}

const agentNameLimit = 60

export type Screen = "claude" | "claude-code" | "codex" | "gemini" | "other"

type Registered = Pick<Client, "name" | "redirectUris">

const claudeCallbacks = ["https://claude.ai/api/mcp/auth_callback", "https://claude.com/api/mcp/auth_callback"]
const googleRelayHosts = [
  "oauth-redirect.googleusercontent.com",
  "oauth-redirect-sandbox.googleusercontent.com",
  "oauth-redirect-test.googleusercontent.com",
]
const googleRelayPath = /^\/[ar]\/user_bound_custom-mcp-[A-Za-z0-9_.-]+$/
const loopbackHosts = ["localhost", "127.0.0.1", "[::1]"]
const webSchemes = ["http:", "https:"]

function loopback(address: string): boolean {
  const url = readUrl(address)
  return url !== undefined && webSchemes.includes(url.protocol) && loopbackHosts.includes(url.hostname)
}

function googleRelay(address: string): boolean {
  const url = readUrl(address)
  if (url === undefined || !googleRelayHosts.includes(url.hostname) || !googleRelayPath.test(url.pathname)) return false
  return address === `https://${url.hostname}${url.pathname}`
}

export function screenFor(client: Registered, used: string): Screen {
  if (claudeCallbacks.includes(used)) return "claude"
  if ([used, ...client.redirectUris].every(googleRelay)) return "gemini"
  const named = (client.name ?? "").trim().toLowerCase()
  if (named.startsWith("claude code") && loopback(used)) return "claude-code"
  if (named.startsWith("codex") && loopback(used)) return "codex"
  return "other"
}

export function rotatesRefresh(client: Registered, used: string): boolean {
  return screenFor(client, used) !== "gemini"
}

export function agentNameOf(client: Registered, used: string): string {
  const screen = screenFor(client, used)
  if (screen === "claude") return "Claude"
  if (screen === "claude-code") return "Claude Code"
  if (screen === "codex") return "Codex"
  if (screen === "gemini") return "Gemini"
  const trimmed = (client.name ?? "")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(0, agentNameLimit)
  return trimmed.length > 0 ? trimmed : (readUrl(used)?.host ?? "")
}

export function registeredRedirect(registered: readonly string[], used: string): boolean {
  if (registered.includes(used)) return true
  const url = readUrl(used)
  if (url === undefined || url.protocol !== "http:" || !loopbackHosts.includes(url.hostname) || url.port === "") {
    return false
  }
  url.port = ""
  return registered.includes(url.href)
}

function redirectAllowed(address: string): boolean {
  const url = readUrl(address)
  if (url === undefined || url.hash !== "") return false
  if (url.protocol === "https:") return true
  return url.protocol === "http:" && loopbackHosts.includes(url.hostname)
}

export type Registration = {
  readonly redirectUris: readonly string[]
  readonly name: string | null
}

export function readRegistration(
  raw: unknown,
): ({ readonly ok: true } & Registration) | { readonly ok: false; readonly refusal: "invalid_client_metadata" } {
  const metadata = readClientMetadata(raw)
  if (!metadata.ok || !metadata.redirectUris.every(redirectAllowed)) {
    return { ok: false, refusal: "invalid_client_metadata" }
  }
  return metadata
}

const registrationsPerHour = 1000
const registrationsPerSourceHour = 60

const recentRegistrationsSql = `
select count(*)::int as everyone, count(*) filter (where coalesce(source, '') = $1)::int as caller
from session.oauth_client
where id not like 'https://%' and registered > now() - interval '1 hour'
`

export async function registerClient(db: Sql, metadata: Registration, source: string | undefined): Promise<Answer> {
  const id = randomUUID()
  const stored = await withLock(db, "client registration", async (client) => {
    await client.query("select session.sweep_unused_clients()")
    const { rows } = await client.query<{ everyone: number; caller: number }>(recentRegistrationsSql, [source ?? ""])
    const counted = rows[0] ?? { everyone: 0, caller: 0 }
    if (counted.caller >= registrationsPerSourceHour || counted.everyone >= registrationsPerHour) return false
    await client.query("insert into session.oauth_client (id, name, redirect_uris, source) values ($1, $2, $3, $4)", [
      id,
      metadata.name,
      metadata.redirectUris,
      source ?? null,
    ])
    return true
  })
  if (!stored) return { status: 429, body: { error: "temporarily_unavailable" } }
  return {
    status: 201,
    body: {
      client_id: id,
      ...(metadata.name === null ? {} : { client_name: metadata.name }),
      redirect_uris: metadata.redirectUris,
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    },
  }
}

export async function saveClient(db: Sql, client: Client): Promise<void> {
  await db.query(
    `insert into session.oauth_client (id, name, redirect_uris) values ($1, $2, $3)
     on conflict (id) do update set name = excluded.name, redirect_uris = excluded.redirect_uris, registered = now()`,
    [client.id, client.name, client.redirectUris],
  )
}

export async function readClient(db: Sql, id: string): Promise<Client | undefined> {
  const result = await db.query<{ id: string; name: string | null; redirect_uris: string[] }>(
    "select id, name, redirect_uris from session.oauth_client where id = $1",
    [id],
  )
  const row = result.rows[0]
  if (row === undefined) return undefined
  return { id: row.id, name: row.name, redirectUris: row.redirect_uris }
}

export function registeredClientName(name: string | null): string {
  const clean = (name ?? "").replace(/[\p{Cc}\p{Cf}]/gu, "").trim()
  return clean === "" || clean.includes("@") ? "Unknown" : clean
}
