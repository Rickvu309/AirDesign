import { crashRoute, crashStackLimit, type CrashReport } from "@airdesign/catalog"

type Send = (report: CrashReport) => void
type CrashOptions = Record<"onUncaughtError" | "onCaughtError" | "onRecoverableError", (error: unknown) => void>

const reportsPerLoad = 10

export const sendCrash: Send = (report) => {
  void fetch(crashRoute.path, {
    method: crashRoute.method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(report),
    keepalive: true,
    credentials: "same-origin",
  }).catch(() => undefined)
}

function described(thrown: unknown, handled: boolean): CrashReport {
  if (!(thrown instanceof Error)) return { type: "Error", handled }
  return { type: thrown.name, stack: (thrown.stack ?? "").slice(0, crashStackLimit), handled }
}

export function watchCrashes(target: Window, send: Send = sendCrash): CrashOptions {
  const seen = new Set<string>()
  const appFrame = `${target.location.origin}/`
  const report = (thrown: unknown, handled: boolean) => {
    const crash = described(thrown, handled)
    const frame = crash.stack?.split("\n").find((line) => line.includes(appFrame)) ?? ""
    const fingerprint = `${crash.type}\n${frame.trim()}`
    if (seen.has(fingerprint) || seen.size >= reportsPerLoad) return
    seen.add(fingerprint)
    send(crash)
  }
  target.addEventListener("error", (event) => report(event.error, false))
  target.addEventListener("unhandledrejection", (event) => report(event.reason, false))
  return {
    onUncaughtError: (error) => {
      report(error, false)
      target.reportError(error)
    },
    onCaughtError: (error) => {
      report(error, true)
      console.error(error)
    },
    onRecoverableError: (error) => target.reportError(error),
  }
}
