import { measureView } from "./view-probe-page.mjs"

const viewUri = "ui://airdesign-view-probe/view.html"
const viewMimeType = "text/html;profile=mcp-app"
const appsExtension = "io.modelcontextprotocol/ui"
const protocolVersions = ["2025-11-25", "2025-06-18", "2025-03-26"]
const longestHold = 240
const largestAnswer = 2_000_000
const largestVisit = 100_000

const plan = {
  holds: [10, 25, 55, 90, 120],
  sizes: [100_000, 200_000, 1_000_000],
  heights: [200, 800, 2000],
  settle: 700,
  patience: 20_000,
}

const style = `
:root { color-scheme: light dark }
body { margin: 0; background: transparent; color: CanvasText; font: 15px/22px system-ui, sans-serif }
#root { box-sizing: border-box; max-width: 520px; padding: 20px }
h1 { margin: 0 0 8px; font-size: 17px; line-height: 24px }
p { margin: 0 0 12px }
.step { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px }
.step[hidden] { display: none }
.step p, textarea { flex-basis: 100% }
textarea { box-sizing: border-box; width: 100%; font: 12px/16px ui-monospace, monospace }
button { min-height: 44px; padding: 0 16px; border: 1px solid GrayText; border-radius: 10px; background: Canvas; color: CanvasText; font: inherit; cursor: pointer }
button.primary { border-color: CanvasText; background: CanvasText; color: Canvas }
button:focus-visible { outline: 2px solid Highlight; outline-offset: 2px }`

export const viewPage = (save, measured = plan) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>AirDesign view probe</title>
    <style>${style}
    </style>
  </head>
  <body>
    <main id="root"></main>
    <script>
;(${measureView.toString()})(${JSON.stringify({ save, ...measured }).replaceAll("<", "\\u003c")})
    </script>
  </body>
</html>
`

const shown = { ui: { resourceUri: viewUri }, "ui/resourceUri": viewUri }
const appOnly = { ui: { resourceUri: viewUri, visibility: ["app"] } }
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const text = { type: "string" }
const number = { type: "number" }
const object = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required })
const answered = (fields) => ({
  content: [{ type: "text", text: JSON.stringify(fields) }],
  structuredContent: fields,
})
const token = () => crypto.randomUUID().slice(0, 8)
const within = (value, most) => Math.min(Math.max(Number(value) || 0, 0), most)

async function saveVisit(store, visit) {
  const body = JSON.stringify(visit)
  if (!/^[0-9a-f]{8}$/.test(visit?.visit) || body.length > largestVisit) return false
  await store.put(`visit/${visit.visit}`, body)
  return true
}

const tools = {
  view_probe_start: {
    title: "Start the view probe",
    description:
      "Start the AirDesign view probe. It shows a small view in the chat that measures what this chat app supports. First write `story`: about 150 words on any subject, so the probe can see whether your words reach the view while you write them. After the call, tell the person to follow the view.",
    inputSchema: object({ story: text }),
    _meta: shown,
    answer: () => {
      const run = `run-${token()}`
      return { ...answered({ run }), _meta: { run } }
    },
  },
  view_probe_heard: {
    title: "Tell the probe what you can see",
    description:
      "Tell the AirDesign view probe which of its words you can see. The probe keeps them with its measurements. Leave out a word you cannot see.",
    inputSchema: object({ run: text, message_word: text, content_word: text, structured_word: text }, ["run"]),
    answer: async ({ run, message_word, content_word, structured_word }, store) => {
      const at = new Date().toISOString()
      const heard = JSON.stringify({ at, run, message_word, content_word, structured_word })
      if (heard.length > largestVisit) return { ...answered({ ok: false }), isError: true }
      await store.put(`heard/${token()}`, heard)
      return answered({ ok: true })
    },
  },
  view_probe_save: {
    title: "Save measurements",
    description: "Save what the view measured.",
    inputSchema: object({ visit: { type: "object" } }),
    _meta: appOnly,
    answer: async ({ visit }, store) => {
      const ok = await saveVisit(store, visit)
      return { ...answered({ ok }), isError: !ok }
    },
  },
  view_probe_hold: {
    title: "Hold a call",
    description: "Answer after the seconds the view asks for.",
    inputSchema: object({ seconds: number }),
    _meta: appOnly,
    answer: async ({ seconds }) => {
      const arrived = Date.now()
      await new Promise((resolve) => setTimeout(resolve, within(seconds, longestHold) * 1000))
      return answered({ arrived, finished: Date.now() })
    },
  },
  view_probe_size: {
    title: "Answer at a size",
    description: "Answer with as many characters as the view asks for.",
    inputSchema: object({ characters: number }),
    _meta: appOnly,
    answer: ({ characters }) => ({
      content: [],
      structuredContent: { filler: "x".repeat(within(characters, largestAnswer)) },
    }),
  },
}

const listedTools = Object.entries(tools).map(([name, { answer: _answer, ...tool }]) => ({
  name,
  ...tool,
  annotations,
}))

const resource = { uri: viewUri, name: "view", title: "AirDesign view probe", mimeType: viewMimeType }

const methods = {
  initialize: ({ protocolVersion }) => ({
    protocolVersion: protocolVersions.includes(protocolVersion) ? protocolVersion : protocolVersions[0],
    capabilities: { tools: {}, resources: {}, extensions: { [appsExtension]: { mimeTypes: [viewMimeType] } } },
    serverInfo: { name: "airdesign-view-probe", title: "AirDesign view probe", version: "1.0.0" },
  }),
  ping: () => ({}),
  "tools/list": () => ({ tools: listedTools }),
  "resources/list": () => ({ resources: [resource] }),
  "resources/templates/list": () => ({ resourceTemplates: [] }),
  "resources/read": (_params, { base }) => {
    const { origin } = new URL(base)
    const domains = [origin]
    return {
      contents: [
        {
          uri: viewUri,
          mimeType: viewMimeType,
          text: viewPage(`${base}/save`),
          _meta: {
            ui: { csp: { connectDomains: domains, resourceDomains: domains }, prefersBorder: true },
            "openai/widgetDomain": origin,
          },
        },
      ],
    }
  },
  "tools/call": ({ name, arguments: args }, { store }) =>
    Object.hasOwn(tools, name)
      ? tools[name].answer(args ?? {}, store)
      : { content: [{ type: "text", text: `No tool ${String(name)}` }], isError: true },
}

async function answerMcp(request, context) {
  const message = await request.json().catch(() => undefined)
  if (typeof message?.method !== "string") return new Response(null, { status: 400 })
  if (message.id === undefined) return new Response(null, { status: 202 })
  const reply = { jsonrpc: "2.0", id: message.id }
  if (!Object.hasOwn(methods, message.method))
    return Response.json({ ...reply, error: { code: -32601, message: `No method ${message.method}` } })
  return Response.json({ ...reply, result: await methods[message.method](message.params ?? {}, context) })
}

async function answerSave(request, { store }) {
  const visit = await request.json().catch(() => undefined)
  const saved = await saveVisit(store, visit)
  return new Response(null, { status: saved ? 204 : 400, headers: { "access-control-allow-origin": "*" } })
}

async function answerResults(_request, { store }) {
  const held = await store.all()
  const under = (prefix) => held.filter(([name]) => name.startsWith(prefix)).map(([, body]) => JSON.parse(body))
  return Response.json(
    { visits: under("visit/"), heard: under("heard/") },
    { headers: { "cache-control": "no-store" } },
  )
}

const routes = { "POST /mcp": answerMcp, "POST /save": answerSave, "GET /results": answerResults }

export async function answerProbe(request, { key, store }) {
  const { origin, pathname } = new URL(request.url)
  const home = `/${key}`
  if (!key || !pathname.startsWith(`${home}/`)) return new Response(null, { status: 404 })
  const path = pathname.slice(home.length)
  const route = routes[`${request.method} ${path}`]
  if (route !== undefined) return route(request, { store, base: origin + home })
  return new Response(null, { status: path === "/mcp" ? 405 : 404 })
}

const kvStore = (kv) => ({
  put: (name, body) => kv.put(name, body),
  all: async () => {
    const { keys } = await kv.list()
    return Promise.all(keys.map(async ({ name }) => [name, await kv.get(name)]))
  },
})

export default {
  fetch: (request, { KEY, RESULTS }) => answerProbe(request, { key: KEY, store: kvStore(RESULTS) }),
}
