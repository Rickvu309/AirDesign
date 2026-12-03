import * as Sentry from "@sentry/node"

type Env = Readonly<Record<string, string | undefined>>

const processCrashes = new Set(["OnUncaughtException", "OnUnhandledRejection"])

export function startSentry(env: Env): void {
  const dsn = env.SENTRY_DSN
  if (!dsn) return
  const environment = env.RAILWAY_ENVIRONMENT_NAME || "development"
  const release = env.RAILWAY_GIT_COMMIT_SHA
  Sentry.init({
    dsn,
    environment,
    ...(release ? { release } : {}),
    tracesSampleRate: environment === "production" ? 0.1 : 1,
    integrations: (defaults) => defaults.filter(({ name }) => !processCrashes.has(name)),
  })
}
