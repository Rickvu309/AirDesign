import { fallbackFont, type LayoutComparison } from "@airdesign/fonts"
import { styles } from "@airdesign/taste"
import { scrubbed } from "@airdesign/catalog"
import { randomBytes } from "node:crypto"
import type { Server } from "node:http"
import { setDefaultAutoSelectFamilyAttemptTimeout, type Socket } from "node:net"

import { linearFeedback } from "./account/linear-feedback.js"
import { anthropicCount, anthropicJson, anthropicTransport } from "./aira/anthropic-transport.js"
import { drawingModel } from "./aira/drawing-model.js"
import { Leaving } from "./platform/leaving.js"
import { DeckListen } from "./platform/listen.js"
import { logSender, sendWithResend, smtpSender, type Sender } from "./platform/mail.js"
import { openPool } from "./platform/pool.js"
import { createApi } from "./server.js"
import { noFrontLine, readStartSettings, type StartRefusal } from "./platform/start-settings.js"
import { drainOriginals } from "./doom/original.js"
import { removeDeletedLayers } from "./doom/doom-deck.js"
import { endIdleRuns, runIdle } from "./doom/idle-runs.js"
import { trimOldHistory } from "./doom/history-backlog.js"
import { countOldHistory, historyTrimOn } from "./doom/history-trim.js"
import { reportSpace } from "./doom/space-counts.js"
import { R2OriginalStore } from "./platform/r2-original-store.js"
import { FolderOriginalStore } from "./platform/folder-original-store.js"
import { FontSource } from "./platform/font-source.js"
import { createSignals, type Signals } from "./signals/signals.js"
import { watchThread } from "./signals/thread-watch.js"
import { truthTally } from "./signals/truth-tally.js"
import { photoService } from "./photo/photo-service.js"
import { openSources, pictureSearch } from "./picture-search/picture-search.js"

const connectAttemptWait = 2_000
const workBound = 120_000
const cutBound = 3_000
export const stopBound = workBound + 8_000

type Environment = Readonly<Record<string, string | undefined>>

export type Started = {
  readonly server: Server
  readonly port: number
  readonly host: string
  readonly commit: string | undefined
  readonly track: Signals
  readonly stop: () => Promise<void>
}

export function startApi(
  env: Environment,
  write: (stream: "stdout" | "stderr", line: string) => void,
  finishWithin: number = workBound,
): Started | StartRefusal {
  const settings = readStartSettings(env)
  if ("refusal" in settings) return settings
  const trimHistory = historyTrimOn && settings.trimHistory
  setDefaultAutoSelectFamilyAttemptTimeout(connectAttemptWait)
  const {
    sessionUrl,
    deckUrl,
    listenUrl,
    port,
    publicOrigin,
    siteOrigin,
    resource,
    cookieDomain,
    hosts,
    commit,
    smokeToken,
    mail,
    r2,
    filesFolder,
    fontLibrary,
    forwardSecret,
    logoDevKey,
    pexelsKey,
    photo,
    accountLimits,
    aira,
    signals,
    intercom,
    compareFontLayout,
  } = settings
  if (settings.believeNoFront) write("stderr", noFrontLine)
  const front = forwardSecret ?? (settings.believeNoFront ? randomBytes(32).toString("hex") : undefined)
  const session = openPool(sessionUrl, "api-session")
  const deck = openPool(deckUrl, "api-deck")
  session.on("error", () => undefined)
  deck.on("error", () => undefined)
  const listen = new DeckListen(listenUrl)
  const truth = truthTally(r2 === undefined ? "folder" : "r2")
  const stored = r2 === undefined ? new FolderOriginalStore(filesFolder, publicOrigin) : new R2OriginalStore(r2)
  const originals = Object.assign(stored, { misnamed: truth.misnamed })
  const send: Sender =
    mail.kind === "resend"
      ? (each) => sendWithResend(each, mail)
      : mail.kind === "smtp"
        ? smtpSender(mail)
        : logSender((line) => write("stdout", line))
  const fonts = new FontSource(originals, fontLibrary ? fetch : null)
  const usualFonts = new Set([
    fallbackFont,
    "Arial",
    "Georgia",
    ...styles.flatMap(({ theme }) => Object.values(theme.fonts)),
  ])
  for (const font of usualFonts) void fonts.warm(font).catch(() => undefined)
  const track = createSignals({ ...signals, secret: aira.secret, commit })
  const watch = watchThread({
    cpu: () => {
      const { user, system } = process.threadCpuUsage()
      return (user + system) / 1_000
    },
    minute: (numbers) => {
      const broken = truth.flush((found) => track(undefined, { event: "truth_broken", properties: scrubbed(found) }))
      write(
        "stdout",
        `thread worst ${String(numbers.worst_ms)} ms p50 ${String(numbers.p50_ms)} ms p99 ${String(numbers.p99_ms)} ms held ${String(numbers.held)} broken ${String(broken)}`,
      )
      track(undefined, { event: "thread_delay", properties: scrubbed(numbers) })
    },
    held: (hold) => track(undefined, { event: "thread_held", properties: scrubbed(hold) }),
  })
  const now = Date.now
  const leaving = new Leaving()
  const server = createApi({
    leaving,
    ...(settings.linear && { forwardFeedback: linearFeedback(settings.linear) }),
    session,
    deck,
    listen,
    publicOrigin,
    siteOrigin,
    resource,
    originals,
    fonts,
    ...(cookieDomain === undefined ? {} : { cookieDomain }),
    send,
    showSignInLink: settings.showSignInLink,
    hosts,
    ...(commit === undefined ? {} : { commit }),
    ...(smokeToken === undefined ? {} : { smokeToken }),
    ...(front === undefined ? {} : { forwardSecret: front }),
    inviteMails: settings.inviteMails,
    ...(logoDevKey === undefined ? {} : { logoDevKey }),
    pictures: pictureSearch(openSources(pexelsKey, now)),
    ...(photo === undefined ? {} : { photoService: photoService(photo) }),
    accountLimits,
    films: settings.earlyAccounts,
    aira: {
      on: aira.on,
      key: aira.key,
      secret: aira.secret,
      limits: aira.limits,
      ...(aira.model === undefined ? {} : { model: aira.model }),
      ...(aira.drawing === undefined ? {} : { drawing: drawingModel(aira.drawing) }),
      transport: anthropicTransport(),
      count: anthropicCount(),
      json: anthropicJson(),
    },
    track,
    crash: track.crash,
    instrumentMcp: track.mcp,
    watch,
    truth,
    ...(intercom && { intercom }),
    ...(settings.admin && {
      admin: {
        settings: settings.admin,
        team: (signals.internalEmails ?? "").split(","),
        userSecret: aira.secret,
        allowance: aira.limits.allowance,
      },
    }),
    trimHistory,
    ...(compareFontLayout
      ? {
          recordFontComparison: (result: LayoutComparison) => console.info("Served font comparison", result),
        }
      : {}),
  })
  if (!trimHistory)
    server.once("listening", () => {
      countOldHistory(deckUrl, (line) => write("stdout", line)).catch(() => {
        write("stderr", "api old history count failed")
      })
    })
  const sockets = new Set<Socket>()
  server.on("connection", (socket) => {
    sockets.add(socket)
    socket.on("close", () => {
      sockets.delete(socket)
    })
  })

  function drain(): void {
    drainOriginals(deck, originals, { batch: 1000 }).catch(() => {
      write("stderr", "api original drain failed")
    })
    removeDeletedLayers(deck).catch(() => {
      write("stderr", "api deleted layers failed")
    })
  }

  let trimming: ReturnType<typeof trimOldHistory> | undefined
  const trimOld = () => {
    if (trimming !== undefined) return
    trimming = trimOldHistory(deckUrl, (line) => write("stdout", line))
    trimming.done
      .catch(() => {
        write("stderr", "api old history trim failed")
      })
      .finally(() => {
        trimming = undefined
      })
  }
  if (trimHistory) server.once("listening", trimOld)
  const trimTimer = trimHistory ? setInterval(trimOld, 86_400_000) : undefined
  trimTimer?.unref()

  const countSpace = () => {
    reportSpace(deckUrl, track).catch(() => {
      write("stderr", "api space count failed")
    })
  }
  if (signals.key !== undefined) server.once("listening", countSpace)
  const spaceTimer = signals.key === undefined ? undefined : setInterval(countSpace, 86_400_000)
  spaceTimer?.unref()

  drain()
  const drainTimer = setInterval(drain, 3_600_000)
  drainTimer.unref()

  const idleTimer = setInterval(() => {
    endIdleRuns(deck, new Date(now() - runIdle)).catch(() => {
      write("stderr", "api idle runs failed")
    })
  }, 20_000)
  idleTimer.unref()

  async function stop(): Promise<void> {
    clearInterval(drainTimer)
    clearInterval(spaceTimer)
    clearInterval(trimTimer)
    await trimming?.stop()
    clearInterval(idleTimer)
    watch.stop()
    leaving.begin()
    server.close()
    write("stdout", `api stopping, requests in progress ${String(leaving.running)}`)
    await leaving.finished(finishWithin)
    if (leaving.running > 0) write("stdout", `api stopped, requests cut ${String(leaving.running)}`)
    for (const socket of sockets) socket.destroy()
    await leaving.finished(cutBound)
    await track.drain()
    await listen.close()
    await session.end()
    await deck.end()
  }

  return { server, port, host: settings.listenHost, commit, track, stop }
}
