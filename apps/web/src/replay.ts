import { buildStamp, scrubbedText } from "@airdesign/catalog"
import * as Sentry from "@sentry/react"
import type { PostHogConfig } from "posthog-js"
import { failedLoad } from "./lib/page-load"

type Settings = {
  readonly MODE: string
  readonly VITE_POSTHOG_KEY?: string | undefined
  readonly VITE_COMMIT?: string | undefined
}

const productionHost = "studio.airdesign.app"
const media = ["img", "image", "picture", "svg", "video", "audio", "canvas", "object", "embed", "iframe"]
const slideCopies = ["[data-slide-thumb]", "[data-print-sheet]"]
const wordAttributes = new Set(["title", "placeholder", "alt", "value", "label", "content"])

const maskWords = (name: string, value: string) =>
  wordAttributes.has(name) || name.startsWith("aria-") || name.startsWith("data-")
    ? "*".repeat(value.length)
    : scrubbedText(value)

const scrubbedProperties = (properties: Readonly<Record<string, unknown>>) =>
  Object.fromEntries(
    Object.entries(properties).map(([name, value]) => [name, typeof value === "string" ? scrubbedText(value) : value]),
  )

const replayOptions = {
  api_host: "https://e.airdesign.app",
  ui_host: "https://us.posthog.com",
  persistence: "sessionStorage",
  person_profiles: "identified_only",
  before_send: (event) =>
    event?.event === "$snapshot" ? { ...event, properties: scrubbedProperties(event.properties) } : null,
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
  enable_recording_console_log: false,
  session_recording: {
    maskAllInputs: true,
    maskTextSelector: "*",
    maskAttributeFn: maskWords,
    blockSelector: [...media, ...slideCopies].join(", "),
    recordHeaders: false,
    recordBody: false,
    recordCrossOriginIframes: false,
    maskCapturedNetworkRequestFn: (request) => ({ ...request, name: scrubbedText(request.name) }),
  },
} satisfies Partial<PostHogConfig>

const loadRecorder = async () => {
  const [{ default: posthog }] = await Promise.all([import("posthog-js"), import("posthog-js/dist/posthog-recorder")])
  return posthog
}

export async function startReplay(
  { MODE, VITE_POSTHOG_KEY, VITE_COMMIT }: Settings,
  browser: Pick<Navigator, "webdriver">,
  page: Pick<Location, "hostname">,
  load: typeof loadRecorder = loadRecorder,
): Promise<void> {
  if (!VITE_POSTHOG_KEY || MODE !== "production" || browser.webdriver || page.hostname !== productionHost) return
  const posthog = await load().catch((error: unknown) => {
    if (failedLoad(error)) return undefined
    throw error
  })
  if (posthog === undefined) return
  const { commit, version } = buildStamp(VITE_COMMIT)
  posthog.init(VITE_POSTHOG_KEY, {
    ...replayOptions,
    loaded: (client) => client.register({ $geoip_disable: true, commit, version }),
  })
  Sentry.getGlobalScope().addEventProcessor((event) => ({
    ...event,
    tags: { ...event.tags, posthog_replay: posthog.get_session_replay_url({ withTimestamp: true }) },
  }))
}
