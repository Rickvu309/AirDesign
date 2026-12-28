import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { createServer, request as forwardTo } from "node:http"
import type { AddressInfo } from "node:net"
import { dirname } from "node:path"
import { expect, type BrowserContext, type Page } from "@playwright/test"
import type { Script } from "../../apps/api/src/testing/aira-replay.ts"
import type { PhotoSite } from "../../apps/api/src/testing/photo-site.ts"
import { watchRequests } from "../request-timeline.ts"
import { test as base } from "./deck-test.ts"
import { sessionCookie, type Production } from "./production.ts"

export const appOrigin = "https://app.example"

type Mail = { readonly to: string; readonly subject: string; readonly text: string; readonly html: string }
export type Answer = {
  readonly status: number
  readonly json: Record<string, unknown>
  readonly cookie: string | undefined
}
export type ToolBlock = { readonly type: string; readonly text?: string; readonly data?: string }

export type Stack = {
  readonly origin: string
  readonly app: string
  readonly hop: string
  readonly mcp: string
  readonly post: (path: string, body: unknown, cookie?: string) => Promise<Answer>
  readonly agentEdit: (deck: string, edit: Record<string, unknown>, cookie: string) => Promise<Answer["json"]>
  readonly toolBlocks: (name: string, args: unknown, cookie: string) => Promise<readonly ToolBlock[]>
  readonly signIn: () => Promise<string>
  readonly emailOf: (cookie: string) => Promise<string>
  readonly signInMail: (email: string) => { readonly link: string; readonly code: string } | undefined
  readonly aira: (...scripts: readonly [Script, ...Script[]]) => void
  readonly hold: () => Promise<void>
  readonly release: () => void
  readonly exhaust: (cookie: string) => Promise<void>
  readonly createFilm: (deck: string, cookie: string) => Promise<void>
  readonly seedTemplate: (deck: string, cookie: string, name: string) => Promise<string>
  readonly photos: Omit<PhotoSite, "service">
  readonly serverPaints: (paints: boolean) => void
  readonly videosFor: (...emails: string[]) => void
  readonly originals: {
    put(url: string, bytes: Uint8Array, headers: Readonly<Record<string, string>>): void
    get(url: string): Uint8Array
  }
}

async function startBlindHop(
  target: string,
): Promise<{ readonly origin: string; readonly close: () => Promise<void> }> {
  const hop = createServer((incoming, outgoing) => {
    const headers = Object.fromEntries(Object.entries(incoming.headers).filter(([name]) => name !== "host"))
    if (headers.origin !== undefined) headers.origin = appOrigin
    const upstream = forwardTo(`${target}${incoming.url ?? "/"}`, { method: incoming.method, headers }, (answer) => {
      outgoing.writeHead(answer.statusCode ?? 502, answer.headers)
      answer.on("data", (chunk: Buffer) => {
        if (!outgoing.destroyed) outgoing.write(chunk)
      })
      answer.on("end", () => outgoing.end())
      answer.on("error", () => outgoing.destroy())
    })
    upstream.on("error", () => outgoing.destroy())
    incoming.pipe(upstream)
  })
  await new Promise<void>((resolve) => {
    hop.listen(0, "127.0.0.1", () => resolve())
  })
  return {
    origin: `http://127.0.0.1:${String((hop.address() as AddressInfo).port)}`,
    close: () =>
      new Promise<void>((resolve) => {
        hop.close(() => resolve())
        hop.closeAllConnections()
      }),
  }
}

function poster(origin: string): Stack["post"] {
  return async (path, body, cookie) => {
    const { formatHeaders } = await import("../../packages/catalog/src/index.ts")
    const response = await fetch(`${origin}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...formatHeaders, ...(cookie === undefined ? {} : { cookie }) },
      body: JSON.stringify(body),
    })
    const text = await response.text()
    return {
      status: response.status,
      json: text.length === 0 ? {} : (JSON.parse(text) as Record<string, unknown>),
      cookie:
        response.headers
          .getSetCookie()
          .map((header) => header.split(";")[0] ?? "")
          .filter((pair) => !pair.endsWith("="))
          .join("; ") || undefined,
    }
  }
}

function toolBlocker(origin: string, mcp: string): Stack["toolBlocks"] {
  return async (name, args, cookie) => {
    const response = await fetch(`${origin}${mcp}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", cookie },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    })
    const data = (await response.text()).split("\n").find((line) => line.startsWith("data:"))
    const answer = JSON.parse(data?.slice("data:".length) ?? "{}") as { result?: { content?: ToolBlock[] } }
    return answer.result?.content ?? []
  }
}

function localOnly(name: string): () => never {
  return () => {
    throw new Error(`${name} needs the local stack, and this run targets the deployed app`)
  }
}

async function deployedStack(production: Production): Promise<Stack> {
  const cookie = await sessionCookie(production)
  const { mcpRoutes } = await import("../../packages/catalog/src/index.ts")
  return {
    origin: production.web,
    app: production.web,
    hop: production.web,
    mcp: mcpRoutes.mcp.path,
    post: poster(production.web),
    agentEdit: localOnly("agentEdit"),
    toolBlocks: toolBlocker(production.web, mcpRoutes.mcp.path),
    signIn: async () => cookie,
    emailOf: localOnly("emailOf"),
    signInMail: localOnly("signInMail"),
    createFilm: localOnly("createFilm"),
    seedTemplate: localOnly("seedTemplate"),
    aira: localOnly("aira"),
    hold: localOnly("hold"),
    release: localOnly("release"),
    exhaust: localOnly("exhaust"),
    photos: {
      hold: localOnly("photos"),
      release: localOnly("photos"),
      refuse: localOnly("photos"),
      shows: localOnly("photos"),
      asked: localOnly("photos"),
    },
    videosFor: localOnly("videosFor"),
    serverPaints: localOnly("serverPaints"),
    originals: { put: localOnly("originals"), get: localOnly("originals") },
  }
}

export const test = base.extend<{ requests: void }, { stack: Stack; production: Production | undefined }>({
  production: [undefined, { option: true, scope: "worker" }],
  requests: [
    async ({ context }, use, testInfo) => {
      const timeline = watchRequests(context)
      await use()
      if (testInfo.status === testInfo.expectedStatus) return
      const file = testInfo.outputPath("requests.txt")
      await mkdir(dirname(file), { recursive: true })
      await writeFile(file, `${timeline()}\n`)
      await testInfo.attach("requests", { path: file, contentType: "text/plain" })
    },
    { auto: true },
  ],
  stack: [
    async ({ production }, use) => {
      if (production !== undefined) {
        await use(await deployedStack(production))
        return
      }
      execFileSync("pnpm", ["--filter", "@airdesign/api", "build"], { stdio: "ignore" })
      const { startEmptyCluster } = await import("../../apps/api/src/testing/postgres-setup.js")
      const { runBootstrap, runSetup } = await import("../../apps/api/src/platform/provision.js")
      const { openPool } = await import("../../apps/api/src/platform/pool.js")
      const { DeckListen } = await import("../../apps/api/src/platform/listen.js")
      const { createApi } = await import("../../apps/api/src/server.js")
      const { createDoom, editDoom } = await import("../../apps/api/src/doom/doom-deck.js")
      const { DeckScreenshots } = await import("../../apps/api/src/doom/deck-screenshots.js")
      const { PausedPictures } = await import("../../apps/api/src/testing/paused-pictures.js")
      const { standIn } = await import("../../apps/api/src/testing/stand-in.js")
      const { Replay } = await import("../../apps/api/src/testing/aira-replay.js")
      const { readSignInMail } = await import("../../apps/api/src/account/testing/read-sign-in-mail.js")
      const { photoSite } = await import("../../apps/api/src/testing/photo-site.js")
      const { mcpRoutes, signInRoutes, accountRoutes } = await import("../../packages/catalog/src/index.ts")
      const { LocalOriginalStore } = await import("../../apps/api/src/platform/local-original-store.js")
      const originals = new LocalOriginalStore(Date.now, "https://original.test")
      const { FontSource } = await import("../../apps/api/src/platform/font-source.js")
      const { fontShelf, offShelf, shelfFolder } = await import("../../tooling/pdf/font-shelf.mjs")
      const { allowance } = await import("../../packages/usage/src/index.ts")
      const cluster = await startEmptyCluster()
      const role = (name: string) =>
        `postgres://${name}:${randomBytes(18).toString("hex")}@127.0.0.1:${String(cluster.port)}/api`
      const environment = {
        ADMIN_DATABASE_URL: cluster.admin,
        SESSION_DATABASE_URL: role("session"),
        DECK_DATABASE_URL: role("deck"),
        LISTEN_DATABASE_URL: role("listen"),
        MIGRATOR_DATABASE_URL: role("migrator"),
      }
      const lines: string[] = []
      const write = (_: string, line: string) => {
        lines.push(line)
      }
      if ((await runBootstrap(environment, write)) !== 0) throw new Error(lines.join("\n"))
      if ((await runSetup(environment, write)) !== 0) throw new Error(lines.join("\n"))
      const session = openPool(environment.SESSION_DATABASE_URL, "browser-session")
      const deck = openPool(environment.DECK_DATABASE_URL, "browser-deck")
      const admin = openPool(cluster.admin, "browser-admin")
      const listen = new DeckListen(environment.LISTEN_DATABASE_URL)
      const mails: Mail[] = []
      const replay = new Replay()
      const early: string[] = []
      const pictures = new PausedPictures()
      const { service: photoService, ...photos } = photoSite()
      const server = createApi({
        session,
        deck,
        listen,
        publicOrigin: appOrigin,
        siteOrigin: "https://site.example",
        resource: "https://mcp.example.test/mcp",
        aira: {
          on: true,
          key: "browser-key-not-real",
          secret: "browser-secret-not-real",
          transport: replay.transport,
          log: () => undefined,
        },
        originals,
        screenshots: new DeckScreenshots(undefined, undefined, pictures),
        photoService,
        films: early,
        logoNet: (await import("./logo-site")).logoSiteNet(),
        fonts: new FontSource(fontShelf(shelfFolder), offShelf),
        send: async (mail) => {
          mails.push(mail)
        },
      })
      await new Promise<void>((resolve) => {
        server.listen(0, "127.0.0.1", () => resolve())
      })
      const origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`
      const hop = await startBlindHop(origin)
      const post = poster(origin)
      const owners = new Map<string, string>()
      await use({
        origin,
        app: appOrigin,
        hop: hop.origin,
        mcp: mcpRoutes.mcp.path,
        post,
        agentEdit: async (deckId, edit, cookie) =>
          (await editDoom(
            deck,
            { deck: deckId as never, edit },
            standIn(owners.get(cookie) ?? "", edit.author as { kind: string; id: string }),
          )) as Answer["json"],
        toolBlocks: toolBlocker(origin, mcpRoutes.mcp.path),
        async signIn() {
          const email = `person${randomBytes(4).toString("hex")}@example.com`
          const asked = await post(signInRoutes.email.path, { email })
          expect(asked.status).toBe(202)
          const { code } = readSignInMail(mails.find((mail) => mail.to === email)?.text ?? "")
          const signed = await post(signInRoutes.code.path, { email, code }, asked.cookie)
          expect(signed.status).toBe(200)
          if (signed.cookie === undefined) throw new Error("cookie")
          expect((await post(accountRoutes.name.path, { name: "Person" }, signed.cookie)).status).toBe(200)
          owners.set(signed.cookie, email)
          return signed.cookie
        },
        emailOf: async (cookie) => owners.get(cookie) ?? "",
        signInMail: (email) => {
          const mail = mails.findLast((each) => each.to === email)
          return mail === undefined ? undefined : readSignInMail(mail.text)
        },
        aira: (...scripts) => replay.play(...scripts),
        hold: () => replay.hold(),
        release: () => replay.release(),
        originals,
        photos,
        videosFor: (...emails) => {
          early.splice(0, early.length, ...emails)
        },
        serverPaints: (paints) => {
          pictures.paused = !paints
        },
        createFilm: async (deckId, cookie) => {
          await createDoom(deck, { deck: deckId as never }, owners.get(cookie) ?? "", { product: "motion" })
        },
        async seedTemplate(deckId, cookie, name) {
          const id = `t${randomBytes(8).toString("hex")}`
          await admin.query(
            `insert into deck.template (id, deck, owner, author_name, author_handle, name, product)
            select $1, $2, email, coalesce(name, ''), handle, $4, (select product from deck.doom where id = $2)
            from session.account where email = $3`,
            [id, deckId, owners.get(cookie), name],
          )
          return id
        },
        async exhaust(cookie) {
          await admin.query(
            `insert into session.aira_ledger (email, spent, monday)
             values ($1, $2, date_trunc('week', now() at time zone 'utc') at time zone 'utc')
             on conflict (email) do update set spent = excluded.spent`,
            [owners.get(cookie), allowance],
          )
        },
      })
      await hop.close()
      await new Promise<void>((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      })
      await listen.close()
      await Promise.all([session.end(), deck.end(), admin.end()])
      await cluster.stop()
    },
    { scope: "worker", timeout: 120_000 },
  ],
})

export async function signInBrowser(context: BrowserContext, cookie: string): Promise<void> {
  await context.addCookies(
    cookie.split("; ").map((pair) => {
      const split = pair.indexOf("=")
      const name = pair.slice(0, split)
      return {
        name,
        value: pair.slice(split + 1),
        domain: "127.0.0.1",
        path: "/",
        httpOnly: name !== "airdesign.account",
        secure: true,
        sameSite: "Lax" as const,
      }
    }),
  )
}

const forwarded = ["/decks/", "/sign-in/", "/doom/", "/templates/", "/creators/", "/logos/"]
const streamed = "/aira/"

export async function forward(page: Page, stack: Stack, country = "US", stamp?: () => number): Promise<string[]> {
  const asked: string[] = []
  const { countryHeader, reloadHeader, reloadStamp } = await import("../../packages/catalog/src/index.ts")
  const served = stamp ?? (() => reloadStamp)
  await page.route(
    (url) =>
      url.pathname === stack.mcp ||
      url.pathname.startsWith(streamed) ||
      forwarded.some((path) => url.pathname.startsWith(path)),
    async (route) => {
      const request = route.request()
      const { pathname, search } = new URL(request.url())
      asked.push(pathname)
      const sent = await request.allHeaders()
      const ownPage = pathname !== stack.mcp && sent.origin === new URL(request.url()).origin
      const headers = { ...sent, ...(ownPage ? { origin: stack.app } : {}), [countryHeader]: country }
      if (pathname.startsWith(streamed)) {
        await route.continue({ url: `${stack.hop}${pathname}${search}`, headers })
        return
      }
      try {
        const answer = await route.fetch({
          url: `${stack.origin}${pathname}${search}`,
          headers,
        })
        await route.fulfill({ response: answer, headers: { ...answer.headers(), [reloadHeader]: String(served()) } })
      } catch {
        await route.abort().catch(() => undefined)
      }
    },
  )
  return asked
}
