import { productVersion } from "@airdesign/catalog"
import { Filmstrip } from "@airdesign/render"
import * as Sentry from "@sentry/react"
import posthog from "posthog-js"
import recorder from "posthog-js/dist/posthog-recorder.js?raw"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"
import { startReplay } from "./replay"

vi.mock("posthog-js", () => ({
  default: {
    init: vi.fn(),
    get_session_replay_url: vi.fn(() => "https://us.posthog.com/project/phc_key/replay/session-1?t=12"),
  },
}))
vi.mock("posthog-js/dist/posthog-recorder", () => ({}))

const key = "phc_key"
const commit = "4acc95d3ec1b2a7f0e9d8c6b5a4f3e2d1c0b9a87"
const person = { webdriver: false }
const agent = { webdriver: true }
const production = { hostname: "studio.airdesign.app" }

afterEach(() => {
  vi.mocked(posthog.init).mockClear()
})

function options() {
  const [token, config] = vi.mocked(posthog.init).mock.calls[0] ?? []
  if (config === undefined) throw new Error("PostHog did not start")
  return { token, config }
}

it("stays off without a key, away from production, outside production mode, and for an automated browser", async () => {
  await startReplay({ MODE: "production" }, person, production)
  await startReplay({ MODE: "production", VITE_POSTHOG_KEY: "" }, person, production)
  await startReplay({ MODE: "development", VITE_POSTHOG_KEY: key }, person, production)
  await startReplay({ MODE: "production", VITE_POSTHOG_KEY: key }, agent, production)
  for (const hostname of ["localhost", "airdesign-pr-12.up.railway.app", "airdesign.app"])
    await startReplay({ MODE: "production", VITE_POSTHOG_KEY: key }, person, { hostname })
  expect(posthog.init).not.toHaveBeenCalled()
})

it("records sessions through our proxy and captures nothing else", async () => {
  await startReplay({ MODE: "production", VITE_POSTHOG_KEY: key, VITE_COMMIT: commit }, person, production)
  const { token, config } = options()
  expect(token).toBe(key)
  expect(config).toMatchObject({
    api_host: "https://e.airdesign.app",
    ui_host: "https://us.posthog.com",
    persistence: "sessionStorage",
    person_profiles: "identified_only",
    disable_session_recording: false,
    disable_external_dependency_loading: true,
    advanced_disable_feature_flags: true,
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_exceptions: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    capture_performance: false,
    disable_surveys: true,
    disable_product_tours: true,
    disable_conversations: true,
    save_referrer: false,
    save_campaign_params: false,
  })
  const client = { register: vi.fn() }
  config.loaded?.(client as never)
  expect(client.register).toHaveBeenCalledExactlyOnceWith({ $geoip_disable: true, commit, version: productVersion })
  const send = config.before_send
  if (typeof send !== "function") throw new Error("before_send must be one function")
  expect(send({ event: "$snapshot", properties: {} } as never)).toMatchObject({ event: "$snapshot" })
  for (const event of ["$pageview", "$exception", "$autocapture", "$$heatmap", "$dead_click", "$web_vitals"])
    expect(send({ event, properties: {} } as never)).toBeNull()
})

it("marks every event unknown when the build named no commit", async () => {
  await startReplay({ MODE: "production", VITE_POSTHOG_KEY: key, VITE_COMMIT: "unknown" }, person, production)
  const client = { register: vi.fn() }
  options().config.loaded?.(client as never)
  expect(client.register).toHaveBeenCalledExactlyOnceWith({
    $geoip_disable: true,
    commit: "unknown",
    version: productVersion,
  })
})

it("masks every text and input and leaves media, console and network out of a recording", async () => {
  await startReplay({ MODE: "production", VITE_POSTHOG_KEY: key }, person, production)
  const { config } = options()
  expect(config.enable_recording_console_log).toBe(false)
  expect(config.session_recording).toMatchObject({
    maskAllInputs: true,
    maskTextSelector: "*",
    recordHeaders: false,
    recordBody: false,
    recordCrossOriginIframes: false,
  })
  expect(config.session_recording?.blockSelector?.split(", ")).toEqual(
    expect.arrayContaining(["img", "svg", "video", "audio", "canvas", "picture", "iframe"]),
  )
  const mask = config.session_recording?.maskAttributeFn
  if (typeof mask !== "function") throw new Error("maskAttributeFn must be one function")
  for (const name of ["title", "placeholder", "alt", "value", "aria-label", "data-slide-title"])
    expect(mask(name, "Q3 Board Plan")).toBe("*************")
  for (const name of ["class", "style", "id", "role"]) expect(mask(name, "deck-card")).toBe("deck-card")
})

type Node = {
  readonly id: number
  readonly attributes?: Readonly<Record<string, unknown>>
  readonly textContent?: string
  readonly childNodes?: readonly Node[]
}
type Snapshot = {
  readonly type: number
  readonly data: { readonly node?: Node; readonly source?: number; readonly id?: number }
}

async function recordedClick(html: string, target: string) {
  const module = "jsdom"
  const { JSDOM } = await import(module)
  const { window } = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true })
  window.eval(recorder)
  const events: Snapshot[] = []
  const emit = (event: Snapshot) => events.push(event)
  const stop = window.__PosthogExtensions__.rrweb.record({ ...options().config.session_recording, emit })
  window.document.querySelector(target)?.dispatchEvent(new window.MouseEvent("click", { bubbles: true }))
  stop()
  const every = (node: Node): readonly Node[] => [node, ...(node.childNodes ?? []).flatMap(every)]
  return {
    nodes: events.flatMap(({ data }) => (data.node === undefined ? [] : every(data.node))),
    pressed: events.flatMap(({ type, data }) => (type === 3 && data.source === 2 ? [data.id] : [])),
  }
}

it("records which small slide a person presses, and nothing painted in it or in the sheet a PDF prints", async () => {
  await startReplay({ MODE: "production", VITE_POSTHOG_KEY: key }, person, production)
  const small = renderToStaticMarkup(createElement(Filmstrip, { width: 160, height: 90, paint: () => null }))
  const painted = "<i>Q3 Board Plan</i>"
  const { nodes, pressed } = await recordedClick(
    `<button data-slide-entry="2" aria-current="true">${small.replace("></div>", `>${painted}</div>`)}</button>
    <div data-print-sheet>${painted}</div>
    <div data-slide-box>${painted}</div>`,
    "button",
  )
  expect(nodes.map(({ textContent }) => textContent?.trim()).filter(Boolean)).toEqual(["** ***** ****"])
  const button = nodes.find(({ attributes }) => attributes?.["aria-current"] === "****")
  expect(pressed).toEqual([button?.id])
})

it("tags every Sentry error with the PostHog replay of its session", async () => {
  await startReplay({ MODE: "production", VITE_POSTHOG_KEY: key }, person, production)
  const tagReplay = Sentry.getGlobalScope().getScopeData().eventProcessors.at(-1)
  if (tagReplay === undefined) throw new Error("no Sentry event processor")
  const event = await tagReplay({ message: "Could not open Q3 Board Plan", tags: { automated: "false" } }, {})
  expect(posthog.get_session_replay_url).toHaveBeenCalledWith({ withTimestamp: true })
  expect(event?.tags).toEqual({
    automated: "false",
    posthog_replay: "https://us.posthog.com/project/phc_key/replay/session-1?t=12",
  })
})

it("hides a present link's token in every address a recording keeps", async () => {
  await startReplay({ MODE: "production", VITE_POSTHOG_KEY: key }, person, production)
  const { config } = options()
  const token = "Qx7_kP2mZr9aBcDeFgHiJk"
  const page = `https://studio.airdesign.app/p/${token}`
  const recording = config.session_recording ?? {}
  expect(recording.maskCapturedNetworkRequestFn?.({ name: page } as never)).toEqual({
    name: "https://studio.airdesign.app/p/[Filtered]",
  })
  expect(recording.maskAttributeFn?.("href", `/p/${token}`, {} as HTMLElement)).toBe("/p/[Filtered]")
  const snapshot = { uuid: "1", event: "$snapshot", properties: { $current_url: page, $snapshot_bytes: 12 } }
  const send = config.before_send
  if (typeof send !== "function") throw new Error("replay must keep one before_send")
  expect(send(snapshot as never)).toMatchObject({
    properties: { $current_url: "https://studio.airdesign.app/p/[Filtered]", $snapshot_bytes: 12 },
  })
})

it("hides the id of a deck or template open to everyone on the link in every address a recording keeps", async () => {
  await startReplay({ MODE: "production", VITE_POSTHOG_KEY: key }, person, production)
  const { config } = options()
  const deck = "kV3pQ9xZ2mLw7RtYb8NcJd4F"
  const page = `https://studio.airdesign.app/s/${deck}`
  const recording = config.session_recording ?? {}
  expect(recording.maskCapturedNetworkRequestFn?.({ name: `/decks/guest/fold?deck=${deck}` } as never)).toEqual({
    name: "/decks/guest/fold?deck=[Filtered]",
  })
  expect(recording.maskAttributeFn?.("href", "/t/t9Hs2LmQ7xWv", {} as HTMLElement)).toBe("/t/[Filtered]")
  const send = config.before_send
  if (typeof send !== "function") throw new Error("replay must keep one before_send")
  expect(send({ uuid: "1", event: "$snapshot", properties: { $current_url: page } } as never)).toMatchObject({
    properties: { $current_url: "https://studio.airdesign.app/s/[Filtered]" },
  })
})

it("goes on without a recording, and reports nothing, when the recorder cannot be fetched", async () => {
  const gone = new TypeError("Failed to fetch dynamically imported module: https://studio.example/assets/module-a1.js")
  const settings = { MODE: "production", VITE_POSTHOG_KEY: key }
  await expect(startReplay(settings, person, production, () => Promise.reject(gone))).resolves.toBeUndefined()
  expect(posthog.init).not.toHaveBeenCalled()
})

it("still reports a recorder that loads and crashes", async () => {
  const crash = new RangeError("Maximum call stack size exceeded")
  const settings = { MODE: "production", VITE_POSTHOG_KEY: key }
  await expect(startReplay(settings, person, production, () => Promise.reject(crash))).rejects.toBe(crash)
})
