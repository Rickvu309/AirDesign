import { buildStamp, scrubbed, scrubbedText } from "@airdesign/catalog"
import * as Sentry from "@sentry/node"

type SentrySettings = {
  readonly dsn: string | undefined
  readonly environment: string
  readonly commit: string | undefined
}

const refusedMcpAccept = /^Not Acceptable: Client must accept /
const processCrashes = new Set(["OnUncaughtException", "OnUnhandledRejection"])

const scrubbedTrace = {
  name: "ScrubbedTrace",
  setup: (client) => {
    client.on("createDsc", (trace) => {
      if (trace.transaction !== undefined) trace.transaction = scrubbedText(trace.transaction)
    })
  },
} satisfies Parameters<typeof Sentry.addIntegration>[0]

export const sentryCollects = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
} satisfies Sentry.NodeOptions["dataCollection"]

export function startSentry({ dsn, environment, commit }: SentrySettings): void {
  if (!dsn) return
  const stamp = buildStamp(commit)
  Sentry.init({
    dsn,
    environment,
    release: stamp.release,
    initialScope: { tags: { commit: stamp.commit, version: stamp.version } },
    tracesSampleRate: environment === "production" ? 0.1 : 1,
    integrations: (defaults) => [...defaults.filter(({ name }) => !processCrashes.has(name)), scrubbedTrace],
    dataCollection: sentryCollects,
    ignoreErrors: [refusedMcpAccept],
    beforeSend: (event) => scrubbed(event),
    beforeSendSpan: (span) => scrubbed(span),
    beforeBreadcrumb: (crumb) => (crumb.category === "console" ? null : scrubbed(crumb)),
  })
}
