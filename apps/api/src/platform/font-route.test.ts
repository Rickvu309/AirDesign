import type { IncomingMessage, ServerResponse } from "node:http"
import { sessionCookieName } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { fontMiddleware, fontRouteList } from "./font-route.js"
import { FontSource } from "./font-source.js"
import { LocalOriginalStore } from "./local-original-store.js"

const upstream: typeof fetch = async (input) => {
  const url = String(input)
  if (url.endsWith("METADATA.pb"))
    return new Response(
      `name: "Montserrat"\nlicense: "OFL"\nfonts {\n style: "normal"\n weight: 400\n filename: "Montserrat-Regular.ttf"\n}`,
    )
  if (url.endsWith("OFL.txt")) return new Response("SIL OPEN FONT LICENSE Version 1.1")
  return new Response(new Uint8Array([0, 1, 0, 0, 3]))
}

const anyone = fontRouteList(async () => "")

const visit = (serve: ReturnType<typeof fontMiddleware>, url: string) =>
  new Promise<number | "next">((resolve) => {
    let status = 0
    const res = {
      writeHead: (code: number) => {
        status = code
      },
      end: () => resolve(status),
    }
    serve({ method: "GET", url } as IncomingMessage, res as unknown as ServerResponse, () => resolve("next"))
  })

it("answers from the fonts it was given and asks only the network it was given", async () => {
  const store = new LocalOriginalStore()
  expect(await new FontSource(store, upstream).family("Montserrat")).toMatchObject({ ok: true })
  const asked: string[] = []
  const offline: typeof fetch = async (input) => {
    asked.push(String(input))
    throw new Error("offline")
  }
  const serve = fontMiddleware(new FontSource(store, offline))

  expect(await visit(serve, "/fonts/family?family=Montserrat")).toBe(200)
  expect(await visit(serve, "/fonts/family?family=Lora")).toBe(503)
  expect(await visit(serve, "/decks")).toBe("next")
  expect(asked).toHaveLength(1)
  expect(asked[0]).toMatch(/\/lora\/METADATA\.pb$/)
})

it("the API's font route answers from the fonts its options give and asks no other network", async () => {
  const store = new LocalOriginalStore()
  expect(await new FontSource(store, upstream).family("Montserrat")).toMatchObject({ ok: true })
  const offline: typeof fetch = async () => {
    throw new Error("offline")
  }
  const [family] = anyone
  let status = 0
  await family?.serve({
    options: { fonts: new FontSource(store, offline) },
    query: new URLSearchParams({ family: "Montserrat" }),
    res: {
      writeHead: (code: number) => {
        status = code
      },
      end: () => undefined,
    } as unknown as ServerResponse,
  })
  expect(status).toBe(200)
})

it("lets a view on another origin read the served fonts", async () => {
  const store = new LocalOriginalStore()
  const fonts = new FontSource(store, upstream)
  const family = await fonts.family("Montserrat")
  const file = family.ok ? new URL(family.faces[0]!.url, "https://studio.example") : undefined
  const headersOf = (path: string, query: URLSearchParams) =>
    new Promise<Record<string, unknown>>((resolve) => {
      let seen: Record<string, unknown> = {}
      const route = anyone.find((each) => each.path === path)
      void route?.serve({
        options: { fonts },
        query,
        res: {
          writeHead: (_code: number, headers: Record<string, unknown>) => {
            seen = headers
          },
          end: () => resolve(seen),
        } as unknown as ServerResponse,
      })
    })
  expect(await headersOf("/fonts/family", new URLSearchParams({ family: "Montserrat" }))).toMatchObject({
    "access-control-allow-origin": "*",
  })
  expect(await headersOf("/fonts/file", file!.searchParams)).toMatchObject({ "access-control-allow-origin": "*" })
})

it("answers an anonymous visitor past its share that the fonts are busy, and serves a signed-in person in their own turn", async () => {
  const hanging = { read: () => new Promise<undefined>(() => undefined), write: async () => undefined }
  const fonts = new FontSource(hanging, upstream, undefined, { perLane: 2, anonymous: 1, total: 8, ceiling: 16 })
  type Asked = Parameters<ReturnType<typeof fontRouteList>[number]["serve"]>[0] & { readonly cookie?: string }
  const routes = fontRouteList(async (visit: Asked) => (visit.cookie === undefined ? "" : "person@example.com"))
  const answer = (family: string, cookie?: string) =>
    new Promise<{ readonly status: number; readonly headers: Record<string, unknown> }>((resolve) => {
      const route = routes.find((each) => each.path === "/fonts/family")
      void route?.serve({
        options: { fonts },
        ...(cookie === undefined ? {} : { cookie }),
        query: new URLSearchParams({ family }),
        res: {
          writeHead: (status: number, headers: Record<string, unknown> = {}) => resolve({ status, headers }),
          end: () => undefined,
        } as unknown as ServerResponse,
      })
    })
  void answer("Lora")
  void answer("Lato")
  void answer("Roboto")
  void answer("Oswald")
  void answer("Raleway")
  const turnedAway = await answer("Montserrat")
  expect(turnedAway).toMatchObject({ status: 503, headers: { "retry-after": "5" } })
  const signedIn = answer("Merriweather", `${sessionCookieName}=held`)
  const raced = await Promise.race([signedIn, Promise.resolve("waiting")])
  expect(raced).toBe("waiting")
})
