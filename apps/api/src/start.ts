import { fallbackFont, type LayoutComparison } from "@airdesign/fonts"
import { styles } from "@airdesign/taste"
import type { Socket } from "node:net"

import { linearFeedback } from "./account/linear-feedback.js"
import { anthropicJson, anthropicTransport } from "./aira/anthropic-transport.js"
import { DeckListen } from "./platform/listen.js"
import { sendWithResend } from "./platform/mail.js"
import { openPool } from "./platform/pool.js"
import { createApi } from "./server.js"
import { startedLine } from "./health-route.js"
import { readStartSettings } from "./platform/start-settings.js"
import { drainOriginals } from "./doom/original.js"
import { removeDeletedLayers } from "./doom/doom-deck.js"
import { endIdleRuns, runIdle } from "./doom/idle-runs.js"
import { R2OriginalStore } from "./platform/r2-original-store.js"
import { FontSource } from "./platform/font-source.js"
import { createSignals, exitOnCrash } from "./signals/signals.js"

const settings = readStartSettings(process.env)

if ("refusal" in settings) {
  process.stderr.write(`${settings.refusal}\n`)
  process.exit(1)
}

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
  resendKey,
  resendFrom,
  r2,
  forwardSecret,
  logoDevKey,
  aira,
  signals,
  intercom,
  compareFontLayout,
} = settings
const session = openPool(sessionUrl, "api-session")
const deck = openPool(deckUrl, "api-deck")
session.on("error", () => undefined)
deck.on("error", () => undefined)
const listen = new DeckListen(listenUrl)
const originals = r2 === undefined ? undefined : new R2OriginalStore(r2)
const fonts = new FontSource(originals)
const usualFonts = new Set([
  fallbackFont,
  "Arial",
  "Georgia",
  ...styles.flatMap(({ theme }) => Object.values(theme.fonts)),
])
for (const font of usualFonts) void fonts.family(font).catch(() => undefined)
const track = createSignals({ ...signals, secret: aira.secret })
const crashed = exitOnCrash(track)
process.on("uncaughtException", crashed)
process.on("unhandledRejection", crashed)
const server = createApi({
  ...(settings.linear && { forwardFeedback: linearFeedback(settings.linear) }),
  session,
  deck,
  listen,
  publicOrigin,
  siteOrigin,
  resource,
  ...(originals === undefined ? {} : { originals }),
  fonts,
  ...(cookieDomain === undefined ? {} : { cookieDomain }),
  send: (mail) => sendWithResend(mail, { key: resendKey, from: resendFrom }),
  ...(hosts === undefined ? {} : { hosts }),
  ...(commit === undefined ? {} : { commit }),
  ...(smokeToken === undefined ? {} : { smokeToken }),
  ...(forwardSecret === undefined ? {} : { forwardSecret }),
  ...(logoDevKey === undefined ? {} : { logoDevKey }),
  aira: { ...aira, transport: anthropicTransport(), json: anthropicJson() },
  track,
  crash: track.crash,
  instrumentMcp: track.mcp,
  ...(intercom && { intercom }),
  ...(compareFontLayout
    ? {
        recordFontComparison: (result: LayoutComparison) => console.info("Served font comparison", result),
      }
    : {}),
})
const sockets = new Set<Socket>()
server.on("connection", (socket) => {
  sockets.add(socket)
  socket.on("close", () => {
    sockets.delete(socket)
  })
})

function drain(): void {
  void drainOriginals(deck, originals, { batch: 1000 })
  removeDeletedLayers(deck).catch(() => {
    process.stderr.write("api deleted layers failed\n")
  })
}

drain()
const drainTimer = setInterval(drain, 3_600_000)
drainTimer.unref()

const idleTimer = setInterval(() => {
  endIdleRuns(deck, new Date(Date.now() - runIdle)).catch(() => {
    process.stderr.write("api idle runs failed\n")
  })
}, 20_000)
idleTimer.unref()

let stopping = false
function stop(): void {
  if (stopping) return
  stopping = true
  clearInterval(drainTimer)
  clearInterval(idleTimer)
  const force = setTimeout(() => {
    process.exit(0)
  }, 5000)
  void track
    .drain()
    .then(() => {
      server.close()
      for (const socket of sockets) socket.destroy()
      return listen.close()
    })
    .then(() => session.end())
    .then(() => deck.end())
    .then(() => {
      clearTimeout(force)
      process.exit(0)
    })
    .catch(() => {
      process.exit(0)
    })
}

process.on("SIGTERM", stop)
process.on("SIGINT", stop)
server.listen(port, "0.0.0.0", () => process.stdout.write(startedLine({ port, commit })))
