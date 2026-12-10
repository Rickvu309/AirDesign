import { scrubbed, scrubbedText } from "@airdesign/catalog"
import * as Sentry from "@sentry/react"
import type { RootOptions } from "react-dom/client"

type Settings = { readonly MODE: string; readonly VITE_SENTRY_DSN?: string | undefined }
type Reports = Record<"onUncaughtError" | "onCaughtError" | "onRecoverableError", (error: unknown) => void>
type ErrorOptions = Required<Pick<RootOptions, "onUncaughtError" | "onCaughtError" | "onRecoverableError">>

const productionHost = "studio.airdesign.app"

const scrubbedTrace = {
  name: "ScrubbedTrace",
  setup: (client) => {
    client.on("createDsc", (trace) => {
      if (trace.transaction !== undefined) trace.transaction = scrubbedText(trace.transaction)
    })
  },
} satisfies Parameters<typeof Sentry.addIntegration>[0]

export const sentryScrubbing = {
  integrations: [scrubbedTrace],
  dataCollection: { cookies: false, httpHeaders: false, httpBodies: [], stackFrameVariables: false },
  beforeSend: (event) => scrubbed(event),
  beforeSendSpan: (span) => scrubbed(span),
  beforeBreadcrumb: (crumb) => (crumb.category === "console" ? null : scrubbed(crumb)),
} satisfies Sentry.BrowserOptions

export function startSentry(
  { MODE, VITE_SENTRY_DSN }: Settings,
  browser: Pick<Navigator, "webdriver">,
  page: Pick<Location, "hostname">,
): void {
  if (!VITE_SENTRY_DSN || page.hostname !== productionHost) return
  Sentry.init({
    dsn: VITE_SENTRY_DSN,
    environment: MODE,
    initialScope: { tags: { automated: String(browser.webdriver) } },
    tracesSampleRate: MODE === "production" ? 0.1 : 1,
    tracePropagationTargets: [/^\//],
    ...sentryScrubbing,
    integrations: [
      ...sentryScrubbing.integrations,
      Sentry.browserTracingIntegration({
        beforeStartSpan: (span) => ({ ...span, name: scrubbedText(span.name) }),
      }),
    ],
  })
}

export function withSentry({ onUncaughtError, onCaughtError, onRecoverableError }: Reports): ErrorOptions {
  return {
    onUncaughtError: Sentry.reactErrorHandler((error) => onUncaughtError(error)),
    onCaughtError: Sentry.reactErrorHandler((error) => onCaughtError(error)),
    onRecoverableError: Sentry.reactErrorHandler((error) => onRecoverableError(error)),
  }
}
