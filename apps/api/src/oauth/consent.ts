import type { readApprovalRequest, readClientRequest } from "@airdesign/catalog"
import { openGrant } from "@airdesign/oauth"

import type { Answer } from "../platform/answer.js"
import type { ClientDocuments } from "./cimd.js"
import { registeredClientName, registeredRedirect, screenFor, type Client } from "./clients.js"
import { newApprovalId, storeApproval } from "./grants.js"
import type { Sql } from "../platform/pool.js"
import { ownResource, readUrl } from "../platform/resource.js"
import { newSecret } from "../platform/secrets.js"
import type { Track } from "../signals/signals.js"

const codeLifetime = 600_000

type ClientRequest = Extract<ReturnType<typeof readClientRequest>, { ok: true }>
type ApprovalRequest = Extract<ReturnType<typeof readApprovalRequest>, { ok: true }>
type Refusal = "client" | "redirect" | "resource"

export type ConsentHost = {
  readonly db: Sql
  readonly clients: ClientDocuments
  readonly own: string
  readonly now: number
  readonly admit: () => Promise<boolean>
}

function refusal(refused: Refusal): Answer {
  return { status: 400, body: { ok: false, refusal: refused } }
}

async function checkedClient(
  host: ConsentHost,
  request: ClientRequest,
): Promise<{ readonly client: Client; readonly redirectUri: string; readonly target: URL } | Answer> {
  const client = await host.clients.client(host.db, request.clientId, host.now, host.admit)
  if (client === "limit") return { status: 429, body: { ok: false, refusal: "limit" } }
  if (client === undefined) return refusal("client")
  if (!registeredRedirect(client.redirectUris, request.redirectUri)) return refusal("redirect")
  const target = readUrl(request.redirectUri)
  if (target === undefined) return refusal("redirect")
  if (!ownResource(request.resource, host.own)) return refusal("resource")
  return { client, redirectUri: request.redirectUri, target }
}

function isAnswer(value: { readonly client: Client } | Answer): value is Answer {
  return "status" in value
}

export async function describeClient(host: ConsentHost, request: ClientRequest): Promise<Answer> {
  const checked = await checkedClient(host, request)
  if (isAnswer(checked)) return checked
  return {
    status: 200,
    body: {
      ok: true,
      client_name: checked.client.name,
      screen: screenFor(checked.client, checked.redirectUri),
      redirect_host: checked.target.host,
    },
  }
}

export async function approve(
  host: ConsentHost,
  request: ApprovalRequest,
  email: string,
  track: Track,
): Promise<Answer> {
  const checked = await checkedClient(host, request)
  if (isAnswer(checked)) return checked
  const code = newSecret()
  await storeApproval(
    host.db,
    {
      id: newApprovalId(),
      grant: openGrant(email),
      clientId: checked.client.id,
      redirectUri: checked.redirectUri,
      challenge: request.challenge,
      codeExpires: host.now + codeLifetime,
    },
    code,
  )
  track(email, { event: "mcp_connected", properties: { client: registeredClientName(checked.client.name) } })
  const { target } = checked
  target.searchParams.set("code", code)
  if (request.state === undefined) target.searchParams.delete("state")
  else target.searchParams.set("state", request.state)
  return { status: 200, body: { ok: true, redirect: target.href } }
}
