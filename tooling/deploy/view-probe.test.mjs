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
same("the bundler adds no name helper, which the page would not have", worker.includes('"keep_names": false'), true)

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

async function chat({ reachable = true, silent = [] } = {}) {
  const served = probe()
  const started = await served.rpc("tools/call", { name: "view_probe_start", arguments: { story: "Once" } })
  const asked = []
  const answers = {
    "ui/initialize": () => ({
      hostInfo: { name: "stand-in" },
      hostCapabilities: {},
      hostContext: { displayMode: "inline", styles: { variables: { "--a": "b" } } },
    }),
    "ui/request-display-mode": () => ({ mode: "fullscreen" }),
    "ui/update-model-context": () => ({}),
    "ui/message": () => ({}),
    "tools/call": (params) => served.rpc("tools/call", params),
  }
  const page = viewPage(`${home}/save`, { holds: [0.01], sizes: [50], heights: [200], settle: 1, patience: 50 })
  const { window } = new JSDOM(page, {
    url: "https://view.test/",
    runScripts: "dangerously",
    beforeParse(view) {
      const tell = (message) =>
        view.dispatchEvent(new view.MessageEvent("message", { source: view, data: { jsonrpc: "2.0", ...message } }))
      view.fetch = (url, init) => (reachable ? served.send(url, init) : Promise.reject(new TypeError("blocked")))
      view.crypto.randomUUID ??= () => crypto.randomUUID()
      view.WebAssembly ??= WebAssembly
      view.postMessage = (message) => {
        asked.push(message)
        if (silent.includes(message.method)) return
        queueMicrotask(async () => {
          if (message.method === "ui/notifications/initialized") {
            tell({ method: "ui/notifications/tool-input-partial", params: { arguments: { story: "On" } } })
            tell({ method: "ui/notifications/tool-input", params: { arguments: { story: "Once" } } })
            tell({ method: "ui/notifications/tool-result", params: { content: started.content } })
          }
          const answer = answers[message.method]
          if (answer !== undefined) tell({ id: message.id, result: await answer(message.params) })
        })
      }
    },
  })
  const { document } = window
  const press = async (label) => {
    const find = () => [...document.querySelectorAll("button")].find((each) => each.textContent === label)
    await until(label, find)
    find().click()
  }
  const finished = async () => {
    await until("the end", () => document.querySelector("textarea") !== null)
    return JSON.parse(document.querySelector("textarea").value)
  }
  return {
    ...served,
    asked,
    document,
    press,
    finished,
    run: started.structuredContent.run,
    close: () => window.close(),
  }
}

const whole = await chat()
await whole.press("Open the larger view")
await whole.press("Send the test message")
await whole.press("It asked me first")
await whole.finished()
const { visits } = await whole.results()
const [visit] = visits
same("one mount keeps one visit", visits.length, 1)
same("the visit names its run", visit.run, whole.run)
same("it says which part of the result carried the run", visit.toolResult.runIn, { content: whole.run })
same("it counts the partial inputs", visit.partials.count, 1)
same("it times the held call", visit.holds["0.01"].finished >= visit.holds["0.01"].arrived, true)
same("it reads how much of an answer arrived", visit.sizes["50"].received, 50)
same("it says WebAssembly ran", visit.webAssembly, "allowed")
same("it keeps the larger view's answer", visit.larger.result, { mode: "fullscreen" })
same("it keeps what the person saw", visit.messageOutcome, "asked")
const spoken = whole.asked.find((message) => message.method === "ui/message").params.content[0].text
same(
  "the message holds its own word and not the shared ones",
  [
    spoken.includes(visit.spoken.message),
    spoken.includes(visit.spoken.content),
    spoken.includes(visit.spoken.structured),
  ],
  [true, false, false],
)
await whole.rpc("tools/call", {
  name: "view_probe_heard",
  arguments: { run: whole.run, message_word: visit.spoken.message },
})
const [heard] = (await whole.results()).heard
same("the model's answer is kept beside it", [heard.run, heard.message_word], [whole.run, visit.spoken.message])
whole.close()

const walled = await chat({ reachable: false })
await walled.finished()
const [carried] = (await walled.results()).visits
same("a view that cannot reach the probe saves through the chat", carried.savedBy.fetch, "TypeError: blocked")
walled.close()

const deaf = await chat({ silent: ["ui/initialize", "tools/call"] })
const unanswered = await deaf.finished()
same("a chat that never answers still ends", unanswered.holds["0.01"].error, "no answer")
same("and its visit is kept", (await deaf.results()).visits.length, 1)
deaf.close()

const cut = await chat({ reachable: false, silent: ["tools/call"] })
await cut.finished()
same(
  "with no way to save, the person is told to copy",
  cut.document.querySelector("#root > p").textContent.includes("Copy them"),
  true,
)
cut.close()
