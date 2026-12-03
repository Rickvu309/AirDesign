import * as Sentry from "@sentry/react"
import type { RootOptions } from "react-dom/client"

type Settings = { readonly MODE: string; readonly VITE_SENTRY_DSN?: string | undefined }
type Reports = Record<"onUncaughtError" | "onCaughtError" | "onRecoverableError", (error: unknown) => void>
type ErrorOptions = Required<Pick<RootOptions, "onUncaughtError" | "onCaughtError" | "onRecoverableError">>

const productionHost = "studio.airdesign.app"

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
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: MODE === "production" ? 0.1 : 1,
    tracePropagationTargets: [/^\//],
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1,
  })
  void Sentry.lazyLoadIntegration("replayIntegration").then(
    (replay) => Sentry.addIntegration(replay()),
    () => undefined,
  )
}

export function withSentry({ onUncaughtError, onCaughtError, onRecoverableError }: Reports): ErrorOptions {
  return {
    onUncaughtError: Sentry.reactErrorHandler((error) => onUncaughtError(error)),
    onCaughtError: Sentry.reactErrorHandler((error) => onCaughtError(error)),
    onRecoverableError: Sentry.reactErrorHandler((error) => onRecoverableError(error)),
  }
}
