import { fontRevision, fontRoutes } from "@airdesign/fonts"
import type { IncomingMessage, ServerResponse } from "node:http"
import { anonymousLane } from "./fair-queue.js"
import { FontBusy, type FontSource } from "./font-source.js"

const anyOrigin = { "access-control-allow-origin": "*" }

type Visit = {
  readonly fonts: FontSource
  readonly query: URLSearchParams
  readonly res: ServerResponse
  readonly lane: string
}

function busy(res: ServerResponse): void {
  res.writeHead(503, { "retry-after": "5", "cache-control": "no-store", ...anyOrigin })
  res.end()
}

async function answered(visit: Visit, answer: (visit: Visit) => Promise<void>): Promise<void> {
  try {
    await answer(visit)
  } catch (error) {
    if (!(error instanceof FontBusy)) throw error
    busy(visit.res)
  }
}

async function family({ fonts, query, res, lane }: Visit): Promise<void> {
  const name = query.get("family")
  if (name === null || name.length > 200) {
    res.writeHead(400)
    res.end()
    return
  }
  const answer = await fonts.family(name, lane)
  res.writeHead(answer.ok ? 200 : 404, {
    "content-type": "application/json",
    "cache-control": answer.ok ? "public, max-age=86400" : "no-store",
    ...anyOrigin,
  })
  res.end(JSON.stringify(answer))
}

async function file({ fonts, query, res, lane }: Visit): Promise<void> {
  const name = query.get("family")
  const file = query.get("file")
  if (name === null || file === null || query.get("v") !== fontRevision) {
    res.writeHead(400)
    res.end()
    return
  }
  const bytes = await fonts.file(name, file, lane)
  if (bytes === undefined) {
    res.writeHead(404)
    res.end()
    return
  }
  res.writeHead(200, {
    "content-type": file.endsWith(".txt")
      ? "text/plain; charset=utf-8"
      : file.endsWith(".otf")
        ? "font/otf"
        : "font/ttf",
    "cache-control": "public, max-age=31536000, immutable",
    "content-length": bytes.length,
    "x-content-type-options": "nosniff",
    ...anyOrigin,
  })
  res.end(bytes)
}

const answers = [
  { path: fontRoutes.family.path, answer: family },
  { path: fontRoutes.file.path, answer: file },
]

type FontVisit = {
  readonly options: { readonly fonts: FontSource }
  readonly query: URLSearchParams
  readonly res: ServerResponse
}

export const fontRouteList = <Visit extends FontVisit>(laneOf: (visit: Visit) => Promise<string>) =>
  answers.map(({ path, answer }) => ({
    method: "GET" as const,
    caller: "own-page" as const,
    path,
    serve: async (visit: Visit) =>
      answered({ fonts: visit.options.fonts, query: visit.query, res: visit.res, lane: await laneOf(visit) }, answer),
  }))

export function fontMiddleware(fonts: FontSource) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const url = new URL(req.url ?? "/", "http://localhost")
    const found = req.method === "GET" ? answers.find((route) => route.path === url.pathname) : undefined
    if (found === undefined) {
      next()
      return
    }
    void answered({ fonts, query: url.searchParams, res, lane: anonymousLane }, found.answer).catch(() => {
      res.writeHead(503)
      res.end()
    })
  }
}
