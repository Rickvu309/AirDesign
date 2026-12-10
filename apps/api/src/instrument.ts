import { readSentrySettings } from "./platform/start-settings.js"
import { startSentry } from "./signals/sentry.js"

startSentry(readSentrySettings(process.env))
