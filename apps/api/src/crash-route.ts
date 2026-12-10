import { crashRoute, crashStackLimit } from "@airdesign/catalog"
import type { JsonHttp } from "./platform/json-route.js"
import type { Route } from "./server.js"

type Visit = Parameters<Route["serve"]>[0]
type CrashHttp = Pick<JsonHttp<Visit>, "signedJson">

const dailyReports = 30
const day = 86_400_000

function requestOrigin(given: string | undefined): string | undefined {
  if (given === undefined) return undefined
  try {
    const { origin } = new URL(given)
    return origin === given && (origin.startsWith("https://") || origin.startsWith("http://")) ? origin : undefined
  } catch {
    return undefined
  }
}

export function crashReportRoute({ signedJson }: CrashHttp): Route {
  const sent = new Map<string, readonly number[]>()
  const admitted = (email: string, at: number): boolean => {
    const recent = (sent.get(email) ?? []).filter((time) => time > at - day)
    const open = recent.length < dailyReports
    sent.set(email, open ? [...recent, at] : recent)
    return open
  }
  return {
    method: crashRoute.method,
    caller: "own-page",
    path: crashRoute.path,
    cap: crashRoute.cap,
    serve: async (visit) => {
      const signed = await signedJson(visit)
      if (signed === undefined) return
      const { email } = signed
      const report = crashRoute.read(signed.raw)
      const origin = requestOrigin(visit.req.headers.origin)
      if (report.ok && origin !== undefined && admitted(email, visit.now())) {
        visit.options.crash({
          source: "web",
          origin,
          email,
          type: report.type,
          stack: (report.stack ?? "").slice(0, crashStackLimit),
          handled: report.handled,
        })
      }
      visit.res.writeHead(204).end()
    },
  }
}
