import * as Sentry from "@sentry/node"

type SentrySettings = {
  readonly dsn: string | undefined
  readonly environment: string
  readonly release: string | undefined
}

const processCrashes = new Set(["OnUncaughtException", "OnUnhandledRejection"])

export function startSentry({ dsn, environment, release }: SentrySettings): void {
  if (!dsn) return
  Sentry.init({
    dsn,
    environment,
    ...(release ? { release } : {}),
    tracesSampleRate: environment === "production" ? 0.1 : 1,
    integrations: (defaults) => defaults.filter(({ name }) => !processCrashes.has(name)),
  })
}
