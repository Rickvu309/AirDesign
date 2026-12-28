import { expect, it, vi } from "vitest"
import { FontLoader, readServedFile } from "./font-load.js"

it("asks for a family and its files where this code was served from, not at the page's address", async () => {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    asked.push(String(input))
    return String(input).includes("/fonts/family")
      ? new Response(
          JSON.stringify({
            ok: true,
            family: "Montserrat",
            faces: [{ url: "/fonts/file?montserrat", style: "normal", weight: "400" }],
          }),
        )
      : new Response(new Uint8Array([1, 2, 3]))
  })
  try {
    expect(await new FontLoader(document, undefined, async () => undefined).load("Montserrat")).toBeNull()
    expect(await readServedFile("/fonts/file?montserrat")).toEqual(new Uint8Array([1, 2, 3]))
    const servedFrom = import.meta.url
    expect(asked).toEqual([
      new URL("/fonts/family?family=Montserrat", servedFrom).href,
      new URL("/fonts/file?montserrat", servedFrom).href,
    ])
    expect(asked.every((url) => !url.startsWith(location.origin))).toBe(true)
  } finally {
    vi.unstubAllGlobals()
  }
})

it("waits for the requested face and shares one load across case variants", async () => {
  let finish = () => {}
  const installed = new Promise<void>((resolve) => {
    finish = resolve
  })
  const requests: string[] = []
  const network: typeof fetch = async (url) => {
    requests.push(String(url))
    return new Response(
      JSON.stringify({
        ok: true,
        family: "Montserrat",
        faces: [{ url: "/fonts/file?montserrat", style: "normal", weight: "100 900" }],
      }),
    )
  }
  const loader = new FontLoader(document, network, async () => installed)
  let heard = 0
  const stop = loader.subscribe(() => {
    heard += 1
  })
  const loaded = loader.load("Montserrat")
  expect(loader.load("montserrat")).toBe(loaded)
  expect(loader.ready("Montserrat")).toBe(false)
  expect(loader.faces("Montserrat")).toBeUndefined()
  finish()
  expect(await loaded).toBeNull()
  expect(loader.ready("Montserrat")).toBe(true)
  expect([heard, loader.settledCount()]).toEqual([2, 1])
  expect(loader.faces("montserrat")).toEqual([{ style: "normal", weight: "100 900" }])
  expect(requests).toEqual(["/fonts/family?family=Montserrat"])
  stop()
  await loader.load("Lato")
  expect(heard).toBe(2)
})

it("permits fallback for unknown names and retries unavailable loads", async () => {
  for (const status of [404, 503]) {
    const loader = new FontLoader(document, async () => new Response(null, { status }))
    expect(await loader.load("Missing")).toEqual({
      family: "Missing",
      refusal: status === 404 ? "unknown" : "unavailable",
    })
    expect(loader.ready("Missing")).toBe(status === 404)
  }
})

it("refuses a manifest that sends the browser off origin", async () => {
  const loader = new FontLoader(
    document,
    async () =>
      new Response(
        JSON.stringify({
          ok: true,
          family: "Montserrat",
          faces: [{ url: "https://fonts.gstatic.com/font.ttf", style: "normal", weight: "400" }],
        }),
      ),
  )
  expect(await loader.load("Montserrat")).toEqual({ family: "Montserrat", refusal: "unavailable" })
})

it("knows a family's faces once its manifest arrives, before its files install", async () => {
  let finish = () => {}
  const installed = new Promise<void>((resolve) => {
    finish = resolve
  })
  let asked = () => {}
  const installing = new Promise<void>((resolve) => {
    asked = resolve
  })
  const network: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        ok: true,
        family: "Montserrat",
        faces: [{ url: "/fonts/file?montserrat", style: "normal", weight: "100 900" }],
      }),
    )
  const loader = new FontLoader(document, network, async () => {
    asked()
    return installed
  })
  const loaded = loader.load("Montserrat")
  await installing
  expect(loader.faces("Montserrat")).toEqual([{ style: "normal", weight: "100 900" }])
  expect(loader.ready("Montserrat")).toBe(false)
  expect(loader.servedFamily("montserrat")).toBeUndefined()
  finish()
  await loaded
  expect(loader.servedFamily("montserrat")).toBe("Montserrat")
})

it("can recover a face in the same document after its file failed to load", async () => {
  let available = false
  const loader = new FontLoader(
    document,
    async () =>
      Response.json({
        ok: true,
        family: "Geist",
        faces: [{ url: "/fonts/file?geist", style: "normal", weight: "400" }],
      }),
    async () => {
      if (!available) throw new Error("file unavailable")
    },
  )
  expect(await loader.load("Geist")).toMatchObject({ refusal: "unavailable" })
  expect(loader.ready("Geist")).toBe(false)
  available = true
  expect(await loader.load("Geist")).toBeNull()
  expect(loader.ready("Geist")).toBe(true)
})

const staticFamilyFaces = (family: string) =>
  ["100", "200", "300", "400", "500", "600", "700", "800", "900"].flatMap((weight) => [
    { url: `/fonts/file?family=${family.toLowerCase()}&w=${weight}&s=normal`, style: "normal" as const, weight },
    { url: `/fonts/file?family=${family.toLowerCase()}&w=${weight}&s=italic`, style: "italic" as const, weight },
  ])

it("loads manifest-only face metadata without installing any font binaries and deduplicates requests", async () => {
  const requests: string[] = []
  let fullInstalls = 0
  let singleInstalls = 0
  const network: typeof fetch = async (url) => {
    requests.push(String(url))
    return Response.json({ ok: true, family: "Poppins", faces: staticFamilyFaces("Poppins") })
  }
  const loader = new FontLoader(
    document,
    network,
    async () => {
      fullInstalls += 1
    },
    async () => {
      singleInstalls += 1
    },
  )
  let notifications = 0
  loader.subscribe(() => {
    notifications += 1
  })
  const first = loader.loadFaces("Poppins")
  const second = loader.loadFaces("poppins")
  expect(second).toBe(first)
  expect(await first).toBeNull()
  expect(loader.facesReady("Poppins")).toBe(true)
  expect(loader.ready("Poppins")).toBe(false)
  expect(loader.faces("Poppins")).toHaveLength(18)
  expect(requests).toEqual(["/fonts/family?family=Poppins"])
  expect(fullInstalls).toBe(0)
  expect(singleInstalls).toBe(0)
  expect(notifications).toBe(1)
  expect(loader.version()).toBe(1)
  expect(await loader.loadFace("Poppins", 700)).toBeNull()
  expect(requests).toEqual(["/fonts/family?family=Poppins"])
  expect(singleInstalls).toBe(1)
  expect(fullInstalls).toBe(0)
})

it("settles unknown families and retries unavailable ones in loadFaces", async () => {
  let status = 503
  let calls = 0
  const loader = new FontLoader(document, async () => {
    calls += 1
    if (status === 200) {
      return Response.json({
        ok: true,
        family: "Merriweather",
        faces: [{ url: "/fonts/file?merriweather-400", style: "normal", weight: "400" }],
      })
    }
    return new Response(null, { status })
  })
  expect(await loader.loadFaces("Merriweather")).toEqual({ family: "Merriweather", refusal: "unavailable" })
  expect(loader.facesReady("Merriweather")).toBe(false)
  status = 200
  expect(await loader.loadFaces("Merriweather")).toBeNull()
  expect(loader.facesReady("Merriweather")).toBe(true)
  expect(calls).toBe(2)

  const missingLoader = new FontLoader(document, async () => new Response(null, { status: 404 }))
  expect(await missingLoader.loadFaces("UnknownFont")).toEqual({ family: "UnknownFont", refusal: "unknown" })
  expect(missingLoader.facesReady("UnknownFont")).toBe(true)
  expect(missingLoader.faces("UnknownFont")).toBeUndefined()
})

it("installs only the single requested face in loadFace and retries on failure", async () => {
  const installedUrls: string[] = []
  let fail = true
  const loader = new FontLoader(
    document,
    async () => Response.json({ ok: true, family: "Poppins", faces: staticFamilyFaces("Poppins") }),
    async () => {
      throw new Error("full install should not run")
    },
    async (file) => {
      if (fail) throw new Error("transient")
      installedUrls.push(file.url)
    },
  )
  expect(await loader.loadFace("Poppins", 700)).toEqual({ family: "Poppins", refusal: "unavailable" })
  expect(loader.faceReady("Poppins", 700)).toBe(false)
  expect(loader.servedFaceFamily("Poppins", 700)).toBeUndefined()
  fail = false
  const pending = loader.loadFace("Poppins", 700)
  expect(loader.loadFace("poppins", 700, false)).toBe(pending)
  expect(await pending).toBeNull()
  expect(loader.faceReady("Poppins", 700)).toBe(true)
  expect(loader.ready("Poppins")).toBe(false)
  expect(installedUrls).toEqual(["/fonts/file?family=poppins&w=700&s=normal"])
  expect(loader.servedFaceFamily("Poppins", 700)).toContain("airdesign-face-")
})
