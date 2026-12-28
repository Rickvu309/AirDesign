import { readFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import { afterEach, beforeEach, expect, it } from "vitest"
import { guestCardPath, guestCardPicturePath } from "@airdesign/catalog"

import worker from "./api-forward.js"

const page = readFileSync(new URL("../index.html", import.meta.url), "utf8")
const slack = "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)"
const messages =
  "Mozilla/5.0 (Macintosh) AppleWebKit/601.2.4 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0"
const teams = "Mozilla/5.0 (compatible; MicrosoftPreview/2.0; +https://aka.ms/MicrosoftPreview)"
const person = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15"

const inApps = [
  "Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36 KAKAOTALK/25.1.0",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [Pinterest/iOS]",
]

let server: Server
let origin: string
let asked: string[]
let card: object | undefined

beforeEach(async () => {
  asked = []
  card = { ok: true, name: 'Fold & "Tear" <1>', rev: 7, picture: { width: 1280, height: 720 } }
  server = createServer((request, response) => {
    asked.push(request.url!)
    response.writeHead(card === undefined ? 404 : 200, { "content-type": "application/json" })
    response.end(JSON.stringify(card ?? { ok: false, refusal: "deck" }))
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  origin = `http://127.0.0.1:${String((server.address() as { port: number }).port)}`
})

afterEach(() => new Promise((resolve) => server.close(resolve)))

const opened = async (agent: string, path = "/s/film1", apiOrigin = origin) => {
  const response = await worker.fetch(
    new Request(`https://studio.example${path}`, { headers: { "user-agent": agent } }),
    {
      API_ORIGIN: apiOrigin,
      ASSETS: { fetch: async () => new Response(page, { headers: { "content-type": "text/html", etag: '"a"' } }) },
    },
  )
  return { text: await response.text(), headers: response.headers, status: response.status }
}

const contentOf = (html: string, name: string) =>
  [...html.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)"/g)]
    .filter(([, key]) => key === name)
    .map(([, , value]) => value)

it("gives a chat the film's own name and picture", async () => {
  for (const agent of [slack, messages, teams]) {
    const { text, headers } = await opened(agent)
    const title = "Fold &amp; &quot;Tear&quot; &lt;1&gt;"
    const picture = `https://studio.example${guestCardPicturePath("film1", 7).replace("&", "&amp;")}`
    expect(contentOf(text, "og:title")).toEqual([title])
    expect(contentOf(text, "twitter:title")).toEqual([title])
    expect(contentOf(text, "og:image")).toEqual([picture])
    expect(contentOf(text, "twitter:image")).toEqual([picture])
    expect(contentOf(text, "og:image:width")).toEqual(["1280"])
    expect(contentOf(text, "twitter:card")).toEqual(["summary_large_image"])
    expect(contentOf(text, "og:description")).toEqual([])
    expect(text).toContain(`<title>${title}</title>`)
    expect(text).toContain('<div id="root">')
    expect(headers.get("cache-control")).toBe("no-store")
    expect(headers.get("etag")).toBeNull()
    expect(headers.get("x-robots-tag")).toBe("noindex, nofollow")
  }
  expect(asked).toEqual(Array.from({ length: 3 }, () => guestCardPath("film1")))
})

it("keeps AirDesign's picture for a film it can't draw", async () => {
  card = { ok: true, name: "Photo film", rev: 2, picture: null }
  const { text } = await opened(slack)
  expect(contentOf(text, "og:title")).toEqual(["Photo film"])
  expect(contentOf(text, "og:image")).toEqual(contentOf(page, "og:image"))
})

it("leaves the page alone for a person, another page, and a link with no card", async () => {
  for (const agent of [person, ...inApps]) expect((await opened(agent)).text).toBe(page)
  expect((await opened(slack, "/s/film1/more")).text).toBe(page)
  expect((await opened(slack, "/")).text).toBe(page)
  expect(asked).toEqual([])
  card = undefined
  expect((await opened(slack)).text).toBe(page)
  expect((await opened(slack, "/s/film1", "http://127.0.0.1:1")).text).toBe(page)
})
