import { appendFileSync, existsSync } from "node:fs"
import { createServer } from "node:http"
import path from "node:path"
import { buildApi } from "./launch-build.mjs"
import { runPostgres, writeAtomic } from "./leftover-runs.mjs"
import { randomBytes } from "node:crypto"
import { fontShelf, shelfFolder, shelveFonts } from "../../../../tooling/pdf/font-shelf.mjs"
import { countedTransport } from "./aira-counts.mjs"
import { scriptedAira } from "./scripted-aira.mjs"
import { verifyImages } from "./verify-images.mjs"
import { fakeOrigins, moveLocation, withAppOrigin } from "./site.mjs"
import { pathToFileURL } from "node:url"
import { packageBuild, packageEntry } from "../../../../tooling/shared/package-build.mjs"

async function serveSignInPage(front, signInWorker, req, res, appOrigin) {
  const url = new URL(req.url ?? "/", "http://site")
  let page = false
  const answer = await signInWorker.fetch(
    new Request(url, { method: req.method, headers: { cookie: req.headers.cookie ?? "" } }),
    {
      APP_ORIGIN: appOrigin,
      ASSETS: {
        fetch: () => {
          page = true
          return Promise.resolve(new Response())
        },
      },
    },
  )
  if (page) front.serveShelf(front.site, url.pathname, req, res)
  else res.writeHead(answer.status, Object.fromEntries(answer.headers)).end()
}

const originalBase = "/verify-original"

function serveOriginal(originals, address, req, res) {
  const chunks = []
  req.on("data", (chunk) => chunks.push(chunk))
  req.on("end", () => {
    try {
      if (req.method === "PUT") {
        originals.put(address, new Uint8Array(Buffer.concat(chunks)), req.headers)
        res.writeHead(200).end()
        return
      }
      const { bytes, headers } = originals.served(address)
      const asked = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "")
      const from = Number(asked?.[1] ?? 0)
      const part = bytes.subarray(from, asked?.[2] ? Number(asked[2]) + 1 : bytes.length)
      const range = { "content-range": `bytes ${from}-${from + part.length - 1}/${bytes.length}` }
      res
        .writeHead(asked === null ? 200 : 206, {
          ...headers,
          "x-content-type-options": "nosniff",
          "accept-ranges": "bytes",
          ...(asked === null ? {} : range),
        })
        .end(Buffer.from(part))
    } catch (error) {
      res.writeHead(req.method === "PUT" ? 412 : 404).end(String(error.message ?? error))
    }
  })
}

function closeServer(server) {
  server.close()
  server.closeAllConnections()
}

export async function serve(run, parts) {
  const log = (line) => appendFileSync(process.env.VERIFY_AIRDESIGN_LOG ?? "/dev/null", `${line}\n`)
  const open = []
  const startup = new AbortController()
  let stopping = false
  const stop = async (why, status = 0) => {
    if (stopping) return
    stopping = true
    startup.abort(new Error(String(why)))
    try {
      log(`stopping: ${String(why)} at ${new Date().toISOString()}`)
    } catch (error) {
      if (error.code !== "ENOENT") process.stderr.write(`${String(error)}\n`)
    }
    for (const close of open.toReversed()) {
      try {
        await close()
      } catch (error) {
        process.stderr.write(`${String(error)}\n`)
      }
    }
    process.exit(status)
  }
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(signal, () => stop(signal))
  process.on("uncaughtException", (error) => stop(`uncaught ${String(error?.stack ?? error)}`, 1))
  process.on("unhandledRejection", (error) => stop(`unhandled ${String(error?.stack ?? error)}`, 1))
  try {
    await startStack(run, parts, open, log, startup.signal)
  } catch (error) {
    await stop(`startup failed ${String(error?.stack ?? error)}`, 1)
  }
}

async function startStack(
  run,
  { repo, toolRepo, apiDist, webDist, siteDist, scratchDir, statePath, airaPath, head, choice },
  open,
  log,
  signal,
) {
  const { runBootstrap, runSetup } = await packageBuild(repo, "@airdesign/api", "platform/provision.js")
  const { openPool } = await packageBuild(repo, "@airdesign/api", "platform/pool.js")
  const { DeckListen } = await packageBuild(repo, "@airdesign/api", "platform/listen.js")
  const { createApi, routes } = await packageBuild(repo, "@airdesign/api", "server.js")
  const { LocalOriginalStore } = await packageBuild(repo, "@airdesign/api", "platform/local-original-store.js")
  const { FontSource } = await packageBuild(repo, "@airdesign/api", "platform/font-source.js")
  const fonts = new FontSource(fontShelf(shelfFolder))
  await shelveFonts(fonts)
  const { Replay } = await packageBuild(repo, "@airdesign/api", "testing/aira-replay.js")
  const { airaModel, airaEffort } = await packageBuild(repo, "@airdesign/api", "aira/aira.js")
  const { anthropicTransport, anthropicCount } = await packageBuild(
    repo,
    "@airdesign/api",
    "aira/anthropic-transport.js",
  )
  const drawingFile = path.join(apiDist, "aira/drawing-model.js")
  const drawing =
    choice.model === undefined && existsSync(drawingFile)
      ? (await packageBuild(repo, "@airdesign/api", "aira/drawing-model.js")).drawingModel("claude-opus-5-6")
      : undefined
  const { PHOTO_URL: photoUrl, PHOTO_SECRET: photoSecret } = process.env
  const photoService =
    photoUrl === undefined || photoSecret === undefined
      ? undefined
      : (await packageBuild(repo, "@airdesign/api", "photo/photo-service.js")).photoService({
          url: photoUrl,
          secret: photoSecret,
        })
  const imageNet = existsSync(path.join(apiDist, "platform/image-fetch.js"))
    ? verifyImages(repo, (await packageBuild(repo, "@airdesign/api", "platform/image-fetch.js")).nodeNet)
    : undefined
  const pictures = existsSync(path.join(apiDist, "picture-search/picture-search.js"))
    ? await packageBuild(repo, "@airdesign/api", "picture-search/picture-search.js").then(
        ({ openSources, pictureSearch }) => pictureSearch(openSources(undefined, Date.now)),
      )
    : undefined
  const { startOwnedEmptyCluster: startCluster } = await packageFromRepoOrTool(
    repo,
    toolRepo,
    "testing/postgres-setup.js",
    "startOwnedEmptyCluster",
  )
  signal.throwIfAborted()
  const postgres = runPostgres(scratchDir(run))
  const state = {
    run,
    pid: process.pid,
    repo,
    commit: head(),
    aira: {
      streams: choice.keyEnv === undefined ? "recorded" : "real",
      model: choice.model ?? airaModel,
      effort: choice.effort ?? airaEffort,
    },
    postgres,
    ready: false,
  }
  const saveState = (value) => writeAtomic(statePath(run), JSON.stringify(value, null, 2))
  saveState(state)
  const starting = startCluster({ dir: path.dirname(postgres.dataDir), signal })
  open.push(async () => {
    const cluster = await starting.catch(() => undefined)
    await cluster?.stop()
  })
  const cluster = await starting
  signal.throwIfAborted()
  const role = (name) => `postgres://${name}:${randomBytes(18).toString("hex")}@127.0.0.1:${String(cluster.port)}/api`
  const environment = {
    ADMIN_DATABASE_URL: cluster.admin,
    SESSION_DATABASE_URL: role("session"),
    DECK_DATABASE_URL: role("deck"),
    LISTEN_DATABASE_URL: role("listen"),
    MIGRATOR_DATABASE_URL: role("migrator"),
  }
  const write = (_, line) => log(line)
  if ((await runBootstrap(environment, write)) !== 0) throw new Error("bootstrap")
  signal.throwIfAborted()
  if ((await runSetup(environment, write)) !== 0) throw new Error("setup")
  signal.throwIfAborted()
  const session = openPool(environment.SESSION_DATABASE_URL, "verify-session")
  open.push(() => session.end())
  const deck = openPool(environment.DECK_DATABASE_URL, "verify-deck")
  open.push(() => deck.end())
  const listen = new DeckListen(environment.LISTEN_DATABASE_URL)
  open.push(() => listen.close())
  const mailFile = path.join(scratchDir(run), "mail.jsonl")
  const airaCounts = path.join(scratchDir(run), "aira-counts.jsonl")
  const aira =
    choice.keyEnv === undefined
      ? scriptedAira({ Replay, repo, file: airaPath(run), log })
      : {
          on: true,
          key: process.env[choice.keyEnv],
          secret: randomBytes(32).toString("hex"),
          transport: anthropicTransport(),
          ...(anthropicCount === undefined ? {} : { count: anthropicCount() }),
          log,
        }
  const originals = new LocalOriginalStore(Date.now, originalBase)
  const api = createApi({
    session,
    deck,
    listen,
    publicOrigin: fakeOrigins.app,
    siteOrigin: fakeOrigins.site,
    resource: "https://mcp.example.test/mcp",
    commit: state.commit,
    originals,
    fonts,
    ...(imageNet === undefined ? {} : { imageNet }),
    ...(photoService === undefined ? {} : { photoService }),
    films: process.env.VITE_AIR_MOTION === "on",
    ...(pictures === undefined ? {} : { pictures }),
    send: async (mail) => {
      appendFileSync(mailFile, `${JSON.stringify(mail)}\n`)
    },
    ...(adminEmails(process.env) === undefined ? {} : { admin: adminEmails(process.env) }),
    aira: {
      ...aira,
      transport: countedTransport(aira.transport, (counts) =>
        appendFileSync(airaCounts, `${JSON.stringify({ at: Date.now(), ...counts })}\n`),
      ),
      model: state.aira.model,
      ...(drawing === undefined ? {} : { drawing }),
      effort: state.aira.effort,
    },
  })
  open.push(() => closeServer(api))
  await new Promise((resolve) => api.listen(0, "127.0.0.1", resolve))
  const apiPort = api.address().port
  const apiPaths = new Set(routes.map((route) => route.path))
  const { countryHeader, signInPaths, signOutPaths } = await packageBuild(repo, "@airdesign/catalog")
  const signInWorker = await import(pathToFileURL(path.join(repo, "apps/site/worker/sign-in-forward.ts")).href)
  const sitePaths = new Set(signInWorker.forwardedPaths ?? [...signInPaths, ...signOutPaths])
  const signInPages = new Set(signInWorker.signInPagePaths ?? [])
  const origins = { app: "", site: "" }
  const shelves = await packageFromRepoOrTool(repo, toolRepo, "front.js", "serveFront")
  const door = {
    web: shelves.shelf(webDist),
    site: shelves.shelf(siteDist, (text) => withAppOrigin(text, origins.app)),
    apiPaths,
    api: {
      port: apiPort,
      headers: (req) => ({ [countryHeader]: req.headers[countryHeader] ?? "US" }),
      location: (location) => moveLocation(location, origins),
    },
  }
  const front = { ...shelves, site: door.site }
  const site = createServer((req, res) => {
    const pathname = new URL(req.url ?? "/", "http://front").pathname
    if (sitePaths.has(pathname)) shelves.forwardToApi(door.api, req, res)
    else if (signInPages.has(pathname)) void serveSignInPage(front, signInWorker.default, req, res, origins.app)
    else shelves.serveShelf(door.site, pathname, req, res)
  })
  const frontServer = createServer((req, res) => {
    const pathname = new URL(req.url ?? "/", "http://front").pathname
    if (pathname.startsWith(`${originalBase}/`)) serveOriginal(originals, req.url ?? pathname, req, res)
    else if (signInPages.has(pathname)) void serveSignInPage(front, signInWorker.default, req, res, origins.app)
    else shelves.serveFront(door, req, res)
  })
  open.push(() => closeServer(site))
  open.push(() => closeServer(frontServer))
  await new Promise((resolve) => site.listen(0, "127.0.0.1", resolve))
  await new Promise((resolve) => frontServer.listen(0, "127.0.0.1", resolve))
  origins.site = `http://127.0.0.1:${String(site.address().port)}`
  const origin = `http://127.0.0.1:${String(frontServer.address().port)}`
  origins.app = origin
  signal.throwIfAborted()
  saveState({ ...state, apiPort, origin, siteOrigin: origins.site, mail: mailFile, airaCounts, ready: true })
  log(`ready ${origin}`)
}

async function packageFromRepoOrTool(repo, toolRepo, file, name) {
  const fromRepo = existsSync(path.join(path.dirname(packageEntry(repo, "@airdesign/api")), file))
    ? await packageBuild(repo, "@airdesign/api", file)
    : {}
  if (fromRepo[name] !== undefined) return fromRepo
  if (repo === toolRepo) throw new Error(`rebuild the API to load ${file}`)
  const entry = path.join(path.dirname(packageEntry(toolRepo, "@airdesign/api")), file)
  const url = pathToFileURL(entry)
  if (existsSync(entry)) {
    const fromTool = await import(url.href)
    if (fromTool[name] !== undefined) return fromTool
  }
  buildApi(toolRepo)
  url.searchParams.set("rebuilt", "1")
  const rebuilt = await import(url.href)
  if (rebuilt[name] === undefined) throw new Error(`rebuild the API to load ${file}`)
  return rebuilt
}

export function adminEmails(env) {
  const emails = (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0)
  if (emails.length === 0) return undefined
  const off = { sentry: undefined, posthog: undefined, github: undefined, intercom: undefined, linear: undefined }
  return { settings: { emails, ...off }, team: (env.INTERNAL_EMAILS ?? "").split(",") }
}
