import { readFileSync } from "node:fs"
import { setTimeout as pause } from "node:timers/promises"
import { JSDOM } from "jsdom"
import { answerProbe, viewPage } from "./view-probe.mjs"
import { same } from "../shared/same.mjs"

const key = "a-key"
const home = `https://probe.test/${key}`

function memoryStore() {
  const held = new Map()
  return { put: async (name, body) => void held.set(name, body), all: async () => [...held] }
}

function probe() {
  const store = memoryStore()
  const send = (url, init) => answerProbe(new Request(url, init), { key, store })
  const rpc = async (method, params) => {
    const answer = await send(`${home}/mcp`, {
      method: "POST",
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    })
    return (await answer.json()).result
  }
  const results = async () => (await send(`${home}/results`)).json()
  return { send, rpc, results }
}

const worker = readFileSync(new URL("view-probe.wrangler.jsonc", import.meta.url), "utf8")
same("the page's source ships as written, with no bundler changing it", worker.includes('"no_bundle": true'), true)

const status = async (send, url, init) => (await send(url, init)).status

const { send, rpc, results } = probe()
same("a wrong key finds nothing", await status(send, "https://probe.test/other/results"), 404)
same("no key finds nothing", await status(send, "https://probe.test/results"), 404)
const unset = await answerProbe(new Request("https://probe.test//results"), { key: "", store: memoryStore() })
same("a probe with no key set answers nobody", unset.status, 404)
same("GET is refused at /mcp", await status(send, `${home}/mcp`), 405)
same(
  "a notification is accepted",
  await status(send, `${home}/mcp`, { method: "POST", body: JSON.stringify({ method: "notifications/initialized" }) }),
  202,
)

const opened = await rpc("initialize", { protocolVersion: "2025-06-18" })
same("initialize keeps a protocol it knows", opened.protocolVersion, "2025-06-18")
same(
  "initialize offers its own for one it does not know",
  (await rpc("initialize", { protocolVersion: "2099-01-01" })).protocolVersion,
  "2025-11-25",
)

const { tools } = await rpc("tools/list")
const forModel = tools.filter((tool) => tool._meta?.ui.visibility === undefined).map((tool) => tool.name)
same("the model sees two tools", forModel, ["view_probe_start", "view_probe_heard"])
const { uri } = tools[0]._meta.ui.resourceUri ? { uri: tools[0]._meta.ui.resourceUri } : {}
const [view] = (await rpc("resources/read", { uri })).contents
same("the start tool's view is served", [view.uri, view.mimeType], [uri, "text/html;profile=mcp-app"])
same("the view may reach only the probe", view._meta.ui.csp.connectDomains, ["https://probe.test"])

const large = await rpc("tools/call", { name: "view_probe_size", arguments: { characters: 9_000_000 } })
same("an answer has a largest size", large.structuredContent.filler.length, 2_000_000)
same("an unknown tool is an error", (await rpc("tools/call", { name: "constructor" })).isError, true)

const save = (visit) => status(send, `${home}/save`, { method: "POST", body: JSON.stringify(visit) })
same("a visit with a made-up name is refused", await save({ visit: "../x" }), 400)
same("a visit that is too large is refused", await save({ visit: "0123abcd", filler: "x".repeat(100_001) }), 400)
same("nothing refused was kept", (await results()).visits, [])

const until = async (what, ready) => {
  const deadline = Date.now() + 10_000
  while (!(await ready())) {
    if (Date.now() > deadline) throw new Error(`Never saw ${what}`)
    await pause(5)
  }
}

async function chat({
  served = probe(),
  reachable = true,
  silent = [],
  changes = [],
  strips = false,
  echoes = false,
  contextDelay = 0,
  kept,
  copies = true,
} = {}) {
  const started = await served.rpc("tools/call", { name: "view_probe_start", arguments: { story: "Once" } })
  const asked = []
  const copied = []
  const answers = {
    "ui/initialize": () => ({
      hostInfo: { name: "stand-in" },
      hostCapabilities: {},
      hostContext: { displayMode: "inline", styles: { variables: { "--a": "b" } } },
    }),
    "ui/request-display-mode": () => ({ mode: "fullscreen" }),
    "ui/update-model-context": () => pause(contextDelay, {}),
    "ui/message": () => ({ sent: true }),
    "tools/call": async (params) => {
      const { structuredContent, ...result } = await served.rpc("tools/call", params)
      return strips ? result : { ...result, structuredContent }
    },
  }
  const page = viewPage(`${home}/save`, { holds: [0.01, 0.02], sizes: [50], heights: [200], settle: 1, patience: 200 })
  const { window } = new JSDOM(page, {
    url: "https://view.test/",
    runScripts: "dangerously",
    beforeParse(view) {
      const tell = (message) =>
        view.dispatchEvent(new view.MessageEvent("message", { source: view, data: { jsonrpc: "2.0", ...message } }))
      if (kept !== undefined) view.localStorage.setItem("airdesign-view-probe", kept)
      view.fetch = (url, init) => {
        if (reachable === "hangs")
          return new Promise((_resolve, reject) =>
            init.signal.addEventListener("abort", () => reject(new Error("timed out"))),
          )
        return reachable ? served.send(url, { ...init, signal: undefined }) : Promise.reject(new TypeError("blocked"))
      }
      view.AbortSignal.timeout ??= (ms) => AbortSignal.timeout(ms)
      view.navigator.sendBeacon = (url, body) => void served.send(url, { method: "POST", body })
      Object.defineProperty(view.navigator, "clipboard", {
        value: { writeText: async (text) => (copies ? void copied.push(text) : Promise.reject(new Error("denied"))) },
      })
      view.crypto.randomUUID ??= () => crypto.randomUUID()
      view.WebAssembly = { instantiate: async (bytes) => WebAssembly.instantiate(Uint8Array.from(bytes)) }
      view.postMessage = (message) => {
        asked.push(message)
        if (message.method === "ui/notifications/size-changed") view.innerHeight = Math.min(message.params.height, 150)
        if (message.method === "ui/request-display-mode") Object.assign(view, { innerWidth: 700, innerHeight: 900 })
        if (silent.includes(message.method)) return
        queueMicrotask(async () => {
          if (message.method === "ui/notifications/initialized") {
            tell({ method: "ui/notifications/tool-input-partial", params: { arguments: { story: "On" } } })
            tell({ method: "ui/notifications/tool-input", params: { arguments: { story: "Once" } } })
            tell({ method: "ui/notifications/tool-result", params: { content: started.content } })
            for (const params of changes) tell({ method: "ui/notifications/host-context-changed", params })
          }
          if (echoes && message.method === "ui/notifications/size-changed")
            tell({ method: "ui/notifications/host-context-changed", params: { containerDimensions: message.params } })
          const answer = answers[message.method]
          if (answer !== undefined) tell({ id: message.id, result: await answer(message.params) })
        })
      }
    },
  })
  const { document } = window
  const labelled = (label) => [...document.querySelectorAll("button")].find((each) => each.textContent === label)
  const press = async (label) => {
    await until(label, () => labelled(label))
    labelled(label).click()
  }
  const says = (words) => until(words, () => document.querySelector("#root > p").textContent.includes(words))
  const shown = () => JSON.parse(document.querySelector("textarea").value)
  const visitWhere = async (what, ready) => {
    let found
    await until(what, async () => {
      found = (await served.results()).visits.at(-1)
      return found !== undefined && ready(found)
    })
    return found
  }
  return {
    ...{ ...served, asked, copied, press, says, shown, visitWhere, window },
    run: started.structuredContent.run,
    close: () => window.close(),
  }
}

const whole = await chat({ changes: [{ safeAreaInsets: { top: 1 } }, { containerDimensions: { width: 700 } }] })
await whole.press("Open the larger view")
await whole.press("Send the test message")
await whole.press("It asked me first")
await whole.says("saved")
const visit = await whole.visitWhere("every answer", (each) => each.messageOutcome && each.message && each.finished)
same("one mount keeps one visit", (await whole.results()).visits.length, 1)
same("the visit names its run", visit.run, whole.run)
same("it says which part of the result carried the run", visit.toolResult.runIn, { content: whole.run })
same("it counts the partial inputs", visit.partials.count, 1)
same("it times the held call", visit.holds["0.01"].finished >= visit.holds["0.01"].arrived, true)
same("it reads how much of an answer arrived", visit.sizes["50"].characters, 50)
same("it says WebAssembly ran", visit.webAssembly, "allowed")
same("it reads the height the chat gave, not the one it asked for", visit.heights["200"], 150)
same(
  "it reads the larger size",
  [visit.larger.result.mode, visit.larger.width, visit.larger.height],
  ["fullscreen", 700, 900],
)
same("it keeps what the person saw", visit.messageOutcome, "asked")
same("it keeps the chat's answer to the message", visit.message.result, { sent: true })
same("it keeps the chat's answer to the shared words", visit.modelContext.result, {})
same("it keeps a change of size and counts the rest", [visit.contextChanges.length, visit.otherContextChanges], [1, 1])
const asks = (method) => whole.asked.find((message) => message.method === method).params
const { text } = asks("ui/message").content[0]
same(
  "the message holds its own word and not the shared ones",
  [visit.spoken.message, visit.spoken.content, visit.spoken.structured].map((word) => text.includes(word)),
  [true, false, false],
)
const shared = asks("ui/update-model-context")
same(
  "each shared word travels in its own part",
  [shared.content[0].text.includes(visit.spoken.content), shared.structuredContent.structured_word],
  [true, visit.spoken.structured],
)
await whole.press("Copy results")
await until("the copy", () => whole.copied.length === 1)
same("Copy gives the answers made after measuring", JSON.parse(whole.copied[0]).messageOutcome, "asked")
await whole.rpc("tools/call", {
  name: "view_probe_heard",
  arguments: { run: whole.run, message_word: visit.spoken.message },
})
const [heard] = (await whole.results()).heard
same("the model's answer is kept beside it", [heard.run, heard.message_word], [whole.run, visit.spoken.message])

const kept = whole.window.localStorage.getItem("airdesign-view-probe")
same("the view leaves its name in storage", kept, `${whole.run} ${visit.visit}`)
const reloaded = await chat({ served: whole, kept })
const again = await reloaded.visitWhere("the reload", (each) => each.visit !== visit.visit)
same("a reload is a second visit that found the first", again.survived.localStorage.value, kept)
reloaded.close()
whole.close()

const walled = await chat({ reachable: false })
const carried = await walled.visitWhere("a visit", (each) => each.finished)
same("a view that cannot reach the probe saves through the chat", carried.savedBy.fetch, "TypeError: blocked")
walled.close()

const hanging = await chat({ reachable: "hangs" })
await hanging.visitWhere("a visit saved through the chat while the direct save hangs", (each) => each.finished)
hanging.close()

const deaf = await chat({ silent: ["ui/initialize", "tools/call"] })
const unanswered = await deaf.visitWhere("a visit in a chat that never answers", (each) => each.finished)
same("a chat that never answers still ends", unanswered.holds["0.01"].error, "no answer")
deaf.close()

const stripped = await chat({ strips: true })
const bare = await stripped.visitWhere("a visit without structured answers", (each) => each.finished)
same(
  "an answer that lost its structured part is not read as a size limit",
  [bare.sizes["50"].characters, bare.sizes["50"].fields.includes("structuredContent"), bare.sizes["50"].error],
  [null, false, undefined],
)
stripped.close()

const echoing = await chat({ echoes: true })
await echoing.visitWhere("a visit in a chat that answers each resize", (each) => each.finished)
await echoing.says("saved")
await pause(50)
const resizes = echoing.asked.length
await pause(100)
same("a chat that answers each resize is not resized forever", echoing.asked.length, resizes)
echoing.close()

const slow = await chat({ contextDelay: 40 })
await slow.press("Open the larger view")
await slow.press("Send the test message")
await slow.visitWhere("a late answer to the shared words", (each) => each.modelContext?.result !== undefined)
slow.close()

const cut = await chat({ reachable: false, silent: ["tools/call"], copies: false })
await cut.says("Copy them")
await cut.press("Open the larger view")
await cut.press("Send the test message")
await cut.press("Nothing happened")
await cut.press("Copy results")
await until("the refused copy", () => cut.shown().clipboard === "Error: denied")
same("the shown results hold the latest answers", cut.shown().messageOutcome, "nothing")
cut.close()

const left = await chat()
await left.press("Open the larger view")
await left.press("Send the test message")
await left.press("It was sent")
left.window.dispatchEvent(new left.window.Event("pagehide"))
left.window.fetch = () => new Promise(() => {})
await left.visitWhere("the last tap of a closed view", (each) => each.messageOutcome === "sent")
left.close()
