import { randomBytes } from "node:crypto"

import { oauthRoutes, readDeckId, shareRoutes } from "@airdesign/catalog"
import { afterAll, beforeAll, expect } from "vitest"

import { ask, askForm, signInByCode, verifierPair, postgresInfo, serve } from "./harness.js"
import { DeckListen, openPool, type Mail, type Sql } from "../index.js"
import { openSql } from "../doom/doom-deck.js"
import { freshChat } from "./reach-stack.js"

export const own = "https://mcp.example.test/mcp"
export const callback = "http://127.0.0.1:8124/owner"
export const origins = { publicOrigin: "https://app.example", siteOrigin: "https://site.example" }
export const invalidToken =
  'Bearer resource_metadata="https://mcp.example.test/.well-known/oauth-protected-resource", error="invalid_token"'

export type Pair = { readonly access: string; readonly refresh: string }
export type Stored = { readonly rev: number; readonly fold: unknown; readonly owner: string }
export type Answer = { readonly ok?: boolean; readonly refusal?: string; readonly rev?: number }
export type Called = {
  readonly status: number
  readonly text: string
  readonly challenge: string | null
  readonly answer?: Answer
  readonly last?: string
}
export type Credential = { readonly cookie: string } | { readonly bearer: string; readonly scheme?: string }
export type Claim = { readonly headers?: Record<string, string>; readonly args?: Record<string, string> }
export const claimFields = ["account", "email", "principal", "sub"] as const

export function deckName(): string {
  const named = readDeckId(`deck${randomBytes(4).toString("hex")}`)
  if (!named.ok) throw new Error(named.refusal)
  return named.deck
}

export function address(mark: string): string {
  return `${mark}${randomBytes(4).toString("hex")}@example.com`
}

export function ownerStack() {
  const mails: Mail[] = []
  const start = 1_000_000
  let clock = start
  let base = ""
  let session: Sql = openPool("postgres://session@127.0.0.1/api")
  let deck: Sql = openPool("postgres://deck@127.0.0.1/api")
  let close = async () => {}

  beforeAll(async () => {
    const info = await postgresInfo()
    session = openPool(info.session, "owner-session")
    deck = openPool(info.deck, "owner-deck")
    const listen = new DeckListen(info.listen)
    const served = await serve({
      ...origins,
      session,
      deck,
      listen,
      resource: own,
      now: () => clock,
      send: async (mail) => {
        mails.push(mail)
      },
    })
    base = served.base
    close = async () => {
      await served.close()
      await listen.close()
      await session.end()
      await deck.end()
    }
  })

  afterAll(async () => {
    await close()
  })

  const sign = (email: string): Promise<string> => signInByCode(base, mails, email)

  async function register(): Promise<string> {
    const reply = await ask(base, "POST", oauthRoutes.register.path, { redirect_uris: [callback] })
    const id = (reply.json as { client_id?: string }).client_id
    if (reply.status !== 201 || id === undefined) throw new Error(reply.text)
    return id
  }

  async function approve(cookie: string, clientId: string, challenge: string): Promise<string> {
    const reply = await ask(
      base,
      "POST",
      oauthRoutes.approve.path,
      { client_id: clientId, redirect_uri: callback, code_challenge: challenge, code_challenge_method: "S256" },
      cookie,
    )
    const redirect = (reply.json as { redirect?: string }).redirect
    if (redirect === undefined) throw new Error(reply.text)
    const code = new URL(redirect).searchParams.get("code")
    if (code === null) throw new Error(redirect)
    return code
  }

  async function exchange(clientId: string, code: string, verifier: string): Promise<Pair | undefined> {
    const reply = await askForm(base, oauthRoutes.token.path, {
      grant_type: "authorization_code",
      code,
      code_verifier: verifier,
      client_id: clientId,
      redirect_uri: callback,
    })
    return pairOf(reply.json)
  }

  async function rotate(clientId: string, refresh: string): Promise<Pair | undefined> {
    const reply = await askForm(base, oauthRoutes.token.path, {
      grant_type: "refresh_token",
      refresh_token: refresh,
      client_id: clientId,
    })
    clock += 60_000
    return pairOf(reply.json)
  }

  function pairOf(json: unknown): Pair | undefined {
    const body = json as { access_token?: string; refresh_token?: string } | undefined
    if (body?.access_token === undefined || body.refresh_token === undefined) return undefined
    return { access: body.access_token, refresh: body.refresh_token }
  }

  async function connection(email: string): Promise<{ readonly cookie: string; readonly pair: Pair }> {
    const cookie = await sign(email)
    const clientId = await register()
    const { verifier, challenge } = verifierPair()
    const pair = await exchange(clientId, await approve(cookie, clientId, challenge), verifier)
    if (pair === undefined) throw new Error("exchange")
    return { cookie, pair }
  }

  async function opened(cookie: string): Promise<string> {
    const id = deckName()
    const reply = await ask(base, "POST", "/doom/create", { deck: id }, cookie)
    if (reply.status !== 200) throw new Error(reply.text)
    return id
  }

  async function shared(cookie: string, email: string, role: "can-view" | "can-edit"): Promise<string> {
    const id = await opened(cookie)
    const reply = await ask(base, "POST", shareRoutes.share.path, { deck: id, email, role }, cookie)
    if (reply.status !== 200) throw new Error(reply.text)
    return id
  }

  async function row(id: string): Promise<Stored | undefined> {
    return (await deck.query<Stored>(openSql, [id])).rows[0]
  }

  function claimOf(email: string): Claim {
    return {
      headers: { "x-airdesign-account": email },
      args: Object.fromEntries(claimFields.map((field) => [field, email])),
    }
  }

  async function call(
    credential: Credential,
    name: string,
    args: Record<string, unknown>,
    claim: Claim = {},
  ): Promise<Called> {
    const response = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...claim.headers,
        ...("cookie" in credential
          ? { cookie: credential.cookie }
          : { authorization: `${credential.scheme ?? "Bearer"} ${credential.bearer}` }),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name,
          arguments: { ...claim.args, ...args },
          ...("cookie" in credential ? { _meta: freshChat() } : {}),
        },
      }),
    })
    const body = await response.text()
    const challenge = response.headers.get("www-authenticate")
    if (response.status !== 200) return { status: response.status, text: body, challenge }
    const data = body
      .split("\n")
      .find((line) => line.startsWith("data: "))
      ?.slice("data: ".length)
    const parsed = JSON.parse(data ?? body) as {
      result?: { content?: { text?: string }[]; structuredContent?: Answer }
    }
    const content = parsed.result?.content ?? []
    const answered = parsed.result?.structuredContent
    return {
      status: response.status,
      text: content[0]?.text ?? body,
      challenge,
      ...(answered === undefined ? {} : { answer: answered }),
      ...(content.length > 0 ? { last: content.at(-1)?.text ?? "" } : {}),
    }
  }

  async function edit(credential: Credential, id: string, claim: Claim = {}) {
    const revision = (await row(id))?.rev ?? 0
    return call(
      credential,
      "airdesign_execute",
      {
        deck: id,
        script: `insert({ parent: "s:3", kind: "text", text: "v${String(revision + 1)}" })`,
      },
      claim,
    )
  }

  function read(credential: Credential, id: string, claim: Claim = {}) {
    return call(credential, "airdesign_execute", { deck: id, script: "get()" }, claim)
  }

  function editRefusalOf(called: Called): string | undefined {
    const parsed = JSON.parse(called.last ?? "{}") as { refusal?: string }
    expect(parsed.refusal).toBe(called.answer?.refusal)
    return called.answer?.refusal ?? called.text
  }

  const landedRev = (called: Called): number | undefined => (called.answer?.ok === true ? called.answer.rev : undefined)

  function readOutcome(called: Called): string | undefined {
    return called.answer?.refusal === undefined ? "landed" : editRefusalOf(called)
  }
  return {
    base: () => base,
    session: () => session,
    tick: (ms: number) => {
      clock += ms
    },
    sign,
    register,
    approve,
    exchange,
    rotate,
    pairOf,
    connection,
    opened,
    shared,
    row,
    claimOf,
    call,
    edit,
    read,
    editRefusalOf,
    landedRev,
    readOutcome,
  }
}
