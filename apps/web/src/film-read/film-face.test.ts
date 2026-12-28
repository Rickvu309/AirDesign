import { exactFamily, fallbackFont, fontRoutes } from "@airdesign/fonts"
import { afterEach, expect, it, vi } from "vitest"
import { faceOf } from "./film-face"

const file = (name: string) => `${fontRoutes.file.path}?file=${name}`
const held: Readonly<Record<string, object>> = {
  Anton: {
    faces: [
      { url: file("slanted"), style: "italic" },
      { url: "https://elsewhere.example/upright", style: "normal" },
      { url: file("upright"), style: "normal" },
    ],
  },
  [fallbackFont]: { faces: [{ url: file("house"), style: "normal" }] },
}

function serve(broken = false) {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (address: string) => {
    asked.push(address)
    const { pathname, searchParams } = new URL(address, "https://films.example")
    if (broken) return new Response("", { status: 503 })
    if (pathname === fontRoutes.file.path) return new Response(searchParams.get("file"))
    const family = held[searchParams.get("family") ?? ""]
    return family === undefined ? new Response("", { status: 404 }) : Response.json(family)
  })
  return asked
}

afterEach(() => vi.unstubAllGlobals())

it("takes the upright cut of a typeface, from our own server only", async () => {
  const asked = serve()
  expect(await (await faceOf("Anton")).text()).toBe("upright")
  expect(asked.every((address) => address.startsWith("/"))).toBe(true)
})

it("opens the very file a layer's letters were laid out with, and never one from elsewhere", async () => {
  const asked = serve()
  expect(await (await faceOf(exactFamily(file("bold")))).text()).toBe("bold")
  expect(asked).toEqual([file("bold")])
  expect(await (await faceOf(exactFamily("https://elsewhere.example/bold"))).text()).toBe("house")
})

it("uses the house typeface for one that is not served", async () => {
  serve()
  expect(await (await faceOf("Nobody Has This")).text()).toBe("house")
})

it("says so when a typeface does not load, so that the film can ask again", async () => {
  serve(true)
  await expect(faceOf("Anton")).rejects.toThrow("503")
})
