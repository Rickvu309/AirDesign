import { buildStamp, scrubbed, scrubbedText } from "@airdesign/catalog"
import * as Sentry from "@sentry/react"
import type { RootOptions } from "react-dom/client"

type Settings = {
  readonly MODE: string
  readonly VITE_SENTRY_DSN?: string | undefined
  readonly VITE_COMMIT?: string | undefined
}
type Reports = Record<"onUncaughtError" | "onCaughtError" | "onRecoverableError", (error: unknown) => void>
type ErrorOptions = Required<Pick<RootOptions, "onUncaughtError" | "onCaughtError" | "onRecoverableError">>

const productionHost = "studio.airdesign.app"
const zaloAppScript = /\bzaloJSV2\b/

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
  ignoreErrors: [zaloAppScript],
  dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], stackFrameVariables: false },
  beforeSend: (event) => scrubbed(event),
  beforeSendSpan: (span) => scrubbed(span),
  beforeBreadcrumb: (crumb) => (crumb.category === "console" ? null : scrubbed(crumb)),
} satisfies Sentry.BrowserOptions

export function startSentry(
  { MODE, VITE_SENTRY_DSN, VITE_COMMIT }: Settings,
  browser: Pick<Navigator, "webdriver">,
  page: Pick<Location, "hostname">,
): void {
  if (!VITE_SENTRY_DSN || page.hostname !== productionHost) return
  const stamp = buildStamp(VITE_COMMIT)
  Sentry.init({
    dsn: VITE_SENTRY_DSN,
    environment: MODE,
    release: stamp.release,
    initialScope: { tags: { automated: String(browser.webdriver), commit: stamp.commit, version: stamp.version } },
    tracesSampleRate: MODE === "production" ? 0.1 : 1,
    tracePropagationTargets: [/^\//],
    ...sentryScrubbing,
    integrations: (defaults) => [
      ...defaults.filter(({ name }) => name !== "BrowserSession"),
      ...sentryScrubbing.integrations,
      Sentry.browserTracingIntegration({
        beforeStartSpan: (span) => ({ ...span, name: scrubbedText(span.name) }),
      }),
    ],
  })
}

function reported(report: (error: unknown) => void) {
  const handle = Sentry.reactErrorHandler((error) => report(error))
  return (error: unknown, { componentStack }: { readonly componentStack?: string | undefined }) =>
    handle(error, componentStack === undefined ? {} : { componentStack })
}

export function withSentry({ onUncaughtError, onCaughtError, onRecoverableError }: Reports): ErrorOptions {
  return {
    onUncaughtError: reported(onUncaughtError),
    onCaughtError: reported(onCaughtError),
    onRecoverableError: reported(onRecoverableError),
  }
}
