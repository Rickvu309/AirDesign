import { resolveFont } from "@airdesign/fonts"
import { expect, it } from "vitest"
import { FontSource, fontLoadsAtOnce } from "./font-source.js"
import { LocalOriginalStore } from "./local-original-store.js"

it("fetches each licensed family once, stores it and serves it after a restart", async () => {
  const store = new LocalOriginalStore()
  const fetched: string[] = []
  const network: typeof fetch = async (input) => {
    const url = String(input)
    fetched.push(url)
    if (url.endsWith("METADATA.pb"))
      return new Response(
        `name: "Montserrat"\nlicense: "OFL"\nfonts {\n style: "normal"\n weight: 400\n filename: "Montserrat-Regular.ttf"\n}`,
      )
    if (url.endsWith("OFL.txt")) return new Response("SIL OPEN FONT LICENSE Version 1.1")
    return new Response(new Uint8Array([0, 1, 0, 0, 3]))
  }
  const source = new FontSource(store, network)
  const [first, second] = await Promise.all([source.family("Montserrat"), source.family("montserrat")])
  expect(first).toEqual(second)
  expect(first).toMatchObject({ ok: true, family: "Montserrat", license: "OFL" })
  expect(fetched).toHaveLength(3)
  const restarted = new FontSource(store, network)
  expect(await restarted.family("Montserrat")).toEqual(first)
  expect(fetched).toHaveLength(3)
  expect(await restarted.family("Montserat")).toEqual({ ok: false, refusal: "unknown", family: "Montserat" })
  expect(await restarted.file("Montserrat", "../../private")).toBeUndefined()
  expect(fetched).toHaveLength(3)
})

it("serves a static named face under its own typeface with independent italic", async () => {
  const network: typeof fetch = async (input) => {
    if (String(input).endsWith("METADATA.pb"))
      return new Response(
        'name: "Lato"\nlicense: "OFL"\nfonts {\n style: "normal"\n weight: 300\n filename: "Lato-Light.ttf"\n}\nfonts {\n style: "italic"\n weight: 300\n filename: "Lato-LightItalic.ttf"\n}\nfonts {\n style: "normal"\n weight: 400\n filename: "Lato-Regular.ttf"\n}',
      )
    return new Response(new Uint8Array([0, 1, 0, 0]))
  }
  const source = new FontSource(new LocalOriginalStore(), network)
  const manifest = await source.family("Lato Light")
  expect(manifest).toMatchObject({
    ok: true,
    family: "Lato Light",
    faces: [
      { file: "Lato-Light.ttf", weight: "400", style: "normal" },
      { file: "Lato-LightItalic.ttf", weight: "400", style: "italic" },
    ],
  })
  expect(await source.family("Lato SemiBold")).toMatchObject({
    ok: true,
    family: "Lato SemiBold",
    faces: [{ file: "Lato-Regular.ttf", weight: "400", style: "normal" }],
  })
  expect(await source.family("Lato ExtraLight")).toMatchObject({
    faces: [
      { file: "Lato-Light.ttf", weight: "400", style: "normal" },
      { file: "Lato-LightItalic.ttf", weight: "400", style: "italic" },
    ],
  })
})

it("serves a variable family's named face pinned to its weight, or to the nearest weight the family holds", async () => {
  const network: typeof fetch = async (input) => {
    if (String(input).endsWith("METADATA.pb"))
      return new Response(
        'name: "Inter"\nlicense: "OFL"\nfonts {\n style: "normal"\n weight: 400\n filename: "Inter[opsz,wght].ttf"\n}\nfonts {\n style: "italic"\n weight: 400\n filename: "Inter-Italic[opsz,wght].ttf"\n}\naxes {\n tag: "wght"\n min_value: 100.0\n max_value: 600.0\n}',
      )
    return new Response(new Uint8Array([0, 1, 0, 0]))
  }
  const source = new FontSource(new LocalOriginalStore(), network)
  expect(await source.family("Inter SemiBold")).toMatchObject({
    ok: true,
    family: "Inter SemiBold",
    faces: [
      { file: "Inter[opsz,wght].ttf", weight: "600", style: "normal" },
      { file: "Inter-Italic[opsz,wght].ttf", weight: "600", style: "italic" },
    ],
  })
  expect(await source.family("Inter Black")).toMatchObject({
    ok: true,
    family: "Inter Black",
    faces: [
      { file: "Inter[opsz,wght].ttf", weight: "600", style: "normal" },
      { file: "Inter-Italic[opsz,wght].ttf", weight: "600", style: "italic" },
    ],
  })
})

it("serves font files from memory once a family has been read", async () => {
  const stored = new LocalOriginalStore()
  let reads = 0
  const store = {
    read: (key: string) => {
      reads += 1
      return stored.read(key)
    },
    write: stored.write.bind(stored),
  }
  const network: typeof fetch = async (input) => {
    if (String(input).endsWith("METADATA.pb"))
      return new Response(
        `name: "Montserrat"\nlicense: "OFL"\nfonts {\n style: "normal"\n weight: 400\n filename: "Montserrat-Regular.ttf"\n}`,
      )
    return new Response(new Uint8Array([0, 1, 0, 0, 3]))
  }
  await new FontSource(store, network).family("Montserrat")
  const source = new FontSource(store, network)
  await source.family("Montserrat")
  const before = reads
  const files = await Promise.all([1, 2, 3, 4].map(() => source.file("Montserrat", "Montserrat-Regular.ttf")))
  expect(files.map((file) => [...(file ?? [])])).toEqual(Array(4).fill([0, 1, 0, 0, 3]))
  await source.file("Montserrat", "Montserrat-Regular.ttf")
  expect(reads - before).toBe(0)
})

it("lets go of the least recently used files past its memory budget", async () => {
  const stored = new LocalOriginalStore()
  let reads = 0
  const store = {
    read: (key: string) => {
      reads += 1
      return stored.read(key)
    },
    write: stored.write.bind(stored),
  }
  const network: typeof fetch = async (input) => {
    if (String(input).endsWith("METADATA.pb"))
      return new Response(
        `name: "Lato"\nlicense: "OFL"\nfonts {\n style: "normal"\n weight: 400\n filename: "Lato-Regular.ttf"\n}\nfonts {\n style: "italic"\n weight: 400\n filename: "Lato-Italic.ttf"\n}`,
      )
    return new Response(new Uint8Array(600))
  }
  const source = new FontSource(store, network, 1000)
  await source.family("Lato")
  await source.file("Lato", "Lato-Regular.ttf")
  await source.file("Lato", "Lato-Italic.ttf")
  const before = reads
  await source.file("Lato", "Lato-Italic.ttf")
  expect(reads - before).toBe(0)
  await source.file("Lato", "Lato-Regular.ttf")
  expect(reads - before).toBe(1)
})

it("loads at most a few font files at once, so many asked families cannot hold more than the budget beside them", async () => {
  let loading = 0
  let most = 0
  const families = ["Roboto", "Lato", "Montserrat", "Inter", "Open Sans", "Poppins", "Merriweather", "Oswald"]
  const store = {
    read: async (key: string) => {
      loading += 1
      most = Math.max(most, loading)
      await new Promise((done) => setTimeout(done, 20))
      loading -= 1
      const family = families.map((name) => resolveFont(name)!).find((each) => key.includes(`/${each.folder}/`))
      if (key.endsWith("METADATA.pb"))
        return new TextEncoder().encode(
          `name: "${family!.family}"\nlicense: "${family!.license}"\nfonts {\n style: "normal"\n weight: 400\n filename: "Face.ttf"\n}`,
        )
      return new Uint8Array(1_000_000)
    },
    write: async () => {},
  }
  const source = new FontSource(store, async () => new Response(null, { status: 500 }))
  const answers = await Promise.all(families.map((family) => source.file(family, "Face.ttf")))
  expect(answers.every((bytes) => bytes?.byteLength === 1_000_000)).toBe(true)
  expect(most).toBeLessThanOrEqual(fontLoadsAtOnce)
})

it("with the font library off, serves every family an offered style names from the copy the image carries, and refuses the rest without a request", async () => {
  const { offeredStyles } = await import("@airdesign/taste")
  const source = new FontSource(new LocalOriginalStore(), null)
  for (const family of new Set(offeredStyles.flatMap(({ theme }) => Object.values(theme.fonts)))) {
    const answer = await source.family(family)
    expect(answer, family).toMatchObject({ ok: true, family })
    if (!answer.ok) continue
    for (const face of answer.faces) {
      const file = new URLSearchParams(face.url.split("?")[1]).get("file") ?? ""
      expect((await source.file(family, file))?.byteLength, file).toBeGreaterThan(100_000)
    }
  }
  expect(await source.family("Lora")).toEqual({ ok: false, refusal: "off", family: "Lora" })
  expect(await source.file("Lora", "OFL.txt")).toBeUndefined()
  expect(await source.family("Geist")).toMatchObject({ ok: true, family: "Geist" })
})
