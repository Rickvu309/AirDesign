import { resolveFont } from "@airdesign/fonts"
import { offeredStyles } from "@airdesign/taste"
import { expect, it, onTestFinished, vi } from "vitest"
import { FairQueue } from "./fair-queue.js"
import { FontBusy, FontSource, fontLoadsAtOnce, fontShares } from "./font-source.js"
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
  expect(fetched).toHaveLength(1)
  for (const file of ["Montserrat-Regular.ttf", "OFL.txt"]) await source.file("Montserrat", file)
  expect(fetched).toHaveLength(3)
  const restarted = new FontSource(store, network)
  expect(await restarted.family("Montserrat")).toEqual(first)
  expect(await restarted.file("Montserrat", "Montserrat-Regular.ttf")).toHaveLength(5)
  expect(fetched).toHaveLength(3)
  expect(await restarted.family("Montserat")).toEqual({ ok: false, refusal: "unknown", family: "Montserat" })
  expect(await restarted.file("Montserrat", "../../private")).toBeUndefined()
  expect(fetched).toHaveLength(3)
})

const weights = [100, 200, 300, 400, 500, 600, 700, 800, 900]
const eighteenFaces = new TextEncoder().encode(
  `name: "Poppins"\nlicense: "OFL"\n${weights
    .flatMap((weight) =>
      ["normal", "italic"].map(
        (style) =>
          `fonts {\n style: "${style}"\n weight: ${String(weight)}\n filename: "Poppins-${String(weight)}-${style}.ttf"\n}`,
      ),
    )
    .join("\n")}`,
)

function poppinsStore() {
  const read: string[] = []
  return {
    read,
    store: {
      read: async (key: string) => {
        read.push(key.split("/").at(-1)!)
        return key.endsWith("METADATA.pb") ? eighteenFaces : new Uint8Array([0, 1, 0, 0])
      },
      write: async () => true,
    },
  }
}

const noNetwork = () => Promise.reject(new Error("no network"))

it("names a family's faces after one read, and reads a face only when it is asked for", async () => {
  const { read, store } = poppinsStore()
  const source = new FontSource(store, noNetwork)
  const answer = await source.family("Poppins")
  expect(answer.ok && answer.faces).toHaveLength(18)
  expect(read).toEqual(["METADATA.pb"])
  await source.file("Poppins", "Poppins-400-normal.ttf")
  expect(read).toEqual(["METADATA.pb", "Poppins-400-normal.ttf"])
})

it("keeps one place in a visitor's queue for each family, so five whole families at once are all served", async () => {
  const families = catalogued.slice(0, 5)
  const store = {
    read: async (key: string) => {
      await new Promise((done) => setTimeout(done, 1))
      const family = families.find((each) => key.includes(`/${each.folder}/`))!
      if (!key.endsWith("METADATA.pb")) return new Uint8Array([0, 1, 0, 0])
      return Buffer.from(
        Buffer.from(eighteenFaces)
          .toString()
          .replace('name: "Poppins"', `name: "${family.family}"`)
          .replace('license: "OFL"', `license: "${family.license}"`),
      )
    },
    write: async () => true,
  }
  const source = new FontSource(store, noNetwork)
  const served = await Promise.all(
    families.map(async ({ family }) => {
      const answer = await source.family(family, "")
      if (!answer.ok) throw new Error(family)
      return Promise.all(answer.faces.map((face) => source.file(family, face.file, "")))
    }),
  )
  expect(served.flat().filter((bytes) => bytes?.byteLength === 4)).toHaveLength(90)
})

it("holds every face of a family the server warms, so the first reader waits for none", async () => {
  const { read, store } = poppinsStore()
  const source = new FontSource(store, noNetwork)
  await source.warm("Poppins")
  expect(new Set(read).size).toBe(19)
  await source.file("Poppins", "Poppins-900-italic.ttf")
  expect(read).toHaveLength(19)
})

it("with the font library off, offers a stored family only when every face of it is stored", async () => {
  const { store } = poppinsStore()
  const part = {
    ...store,
    read: async (key: string) => (key.endsWith("Poppins-900-italic.ttf") ? undefined : store.read(key)),
  }
  expect(await new FontSource(store, null).family("Poppins")).toMatchObject({ ok: true })
  expect(await new FontSource(part, null).family("Poppins")).toEqual({ ok: false, refusal: "off", family: "Poppins" })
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

it("serves font files from memory once a family has been warmed", async () => {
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
  const source = new FontSource(store, network)
  await source.warm("Montserrat")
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
    write: async () => true,
  }
  const source = new FontSource(store, async () => new Response(null, { status: 500 }))
  const answers = await Promise.all(families.map((family) => source.file(family, "Face.ttf")))
  expect(answers.every((bytes) => bytes?.byteLength === 1_000_000)).toBe(true)
  expect(most).toBeLessThanOrEqual(fontLoadsAtOnce)
})

it("with the font library off, serves every family an offered style names from the copy the image carries, and refuses the rest without a request", async () => {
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

const named = [
  "Roboto",
  "Open Sans",
  "Lato",
  "Montserrat",
  "Oswald",
  "Raleway",
  "Poppins",
  "Merriweather",
  "Nunito",
  "Playfair Display",
  "Rubik",
  "Ubuntu",
  "PT Sans",
  "Lora",
  "Work Sans",
  "Fira Sans",
  "Quicksand",
  "Mulish",
  "Barlow",
  "Inconsolata",
  "Titillium Web",
  "Karla",
  "Josefin Sans",
  "Libre Baskerville",
  "Arimo",
  "Cabin",
  "Dosis",
  "Bitter",
  "Anton",
  "Heebo",
  "Hind",
  "Crimson Text",
  "Libre Franklin",
  "Source Code Pro",
  "Oxygen",
  "Exo 2",
  "Kanit",
  "Manrope",
  "Inter",
  "DM Sans",
  "Space Grotesk",
  "Cormorant Garamond",
  "EB Garamond",
  "Archivo",
  "Bebas Neue",
  "Abril Fatface",
  "Pacifico",
  "Dancing Script",
  "Lobster",
  "Comfortaa",
  "Righteous",
  "Cairo",
  "Assistant",
  "Prompt",
  "Overpass",
  "Varela Round",
  "Signika",
  "Asap",
  "Maven Pro",
]
const catalogued = [
  ...new Map(
    named
      .map((name) => resolveFont(name))
      .filter((family) => family !== undefined && family.folder !== "local")
      .map((family) => [family!.folder, family!] as const),
  ).values(),
]

function heldStore() {
  const read: string[] = []
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  let holding = false
  return {
    read,
    hold: () => (holding = true),
    release: () => release(),
    store: {
      read: async (key: string) => {
        read.push(key)
        if (holding) await released
        const folder = key.split("/").slice(2, -1).join("/")
        const family = catalogued.find((each) => each.folder === folder)!
        if (!key.endsWith("METADATA.pb")) return new Uint8Array(16)
        return new TextEncoder().encode(
          `name: "${family.family}"\nlicense: "${family.license}"\nfonts {\n style: "normal"\n weight: 400\n filename: "Face-Regular.ttf"\n}`,
        )
      },
      write: async () => true,
    },
  }
}

function lineWatch() {
  const add = vi.spyOn(FairQueue.prototype, "add")
  onTestFinished(() => add.mockRestore())
  const asked = () => new Set(add.mock.calls.map(([, load]) => load)).size
  return (loads: number) => vi.waitFor(() => expect(asked()).toBe(loads), { timeout: 4_000, interval: 5 })
}

const oneTurnEach = fontLoadsAtOnce + 2
const personLane = "person@example.com"

it("loads a signed-in person's font in their own turn while anonymous callers flood the loader, and turns the flood away past its share", async () => {
  expect(catalogued.length).toBeGreaterThan(50)
  const [honest, ...flooding] = catalogued
  const { read, hold, release, store } = heldStore()
  const source = new FontSource(store, noNetwork)
  await source.family(honest!.family)
  hold()
  read.length = 0
  const inLine = lineWatch()
  const flood = flooding.map((family) =>
    source.file(family.family, "Face-Regular.ttf", "").then(
      () => "served",
      (error: unknown) => (error instanceof FontBusy ? "busy" : "failed"),
    ),
  )
  await inLine(flooding.length)
  const person = source.file(honest!.family, "Face-Regular.ttf", personLane)
  await inLine(flooding.length + 1)
  release()
  expect(await person).toBeDefined()
  expect(read.slice(0, oneTurnEach)).toContainEqual(expect.stringContaining(`/${honest!.folder}/Face-Regular.ttf`))
  const answers = await Promise.all(flood)
  expect(answers.filter((answer) => answer === "busy")).toHaveLength(
    flooding.length - fontShares.anonymous - fontLoadsAtOnce,
  )
  expect(answers.filter((answer) => answer === "failed")).toEqual([])
})

it("lets a second caller of a family pull its waiting load into their own turn", async () => {
  const [shared, ...others] = catalogued
  const flooding = others.slice(0, 30)
  const { read, hold, release, store } = heldStore()
  hold()
  const source = new FontSource(store, noNetwork)
  const inLine = lineWatch()
  const flood = flooding.map((family) => source.family(family.family, ""))
  await inLine(flooding.length)
  const anonymous = source.file(shared!.family, "Face-Regular.ttf", "")
  await inLine(flooding.length + 1)
  const person = source.file(shared!.family, "Face-Regular.ttf", personLane)
  release()
  expect(await person).toBeDefined()
  expect(read.slice(0, oneTurnEach)).toContainEqual(expect.stringContaining(`/${shared!.folder}/METADATA.pb`))
  await Promise.all([...flood, anonymous])
})

it("reads a face in a person's own turn when an anonymous caller asked for it in the same moment", async () => {
  const [shared, ...others] = catalogued
  const flooding = others.slice(0, 24)
  const { read, hold, release, store } = heldStore()
  const source = new FontSource(store, noNetwork)
  await source.family(shared!.family)
  hold()
  read.length = 0
  const inLine = lineWatch()
  const flood = flooding.map((family) => source.family(family.family, ""))
  await inLine(flooding.length)
  const faces = ["", personLane].map((lane) => source.file(shared!.family, "Face-Regular.ttf", lane))
  await inLine(flooding.length + 1)
  release()
  await Promise.all(faces)
  expect(read.slice(0, oneTurnEach)).toContainEqual(expect.stringContaining(`/${shared!.folder}/Face-Regular.ttf`))
  await Promise.all(flood)
})

it("keeps one visitor's flood in that visitor's lane, so another visitor is queued, not refused, and bundled fonts answer at once", async () => {
  const hanging = { read: () => new Promise<undefined>(() => undefined), write: async () => undefined }
  const source = new FontSource(hanging, () => Promise.reject(new Error("no network")), undefined, {
    perLane: 8,
    anonymous: 1,
    total: 16,
    ceiling: 64,
  })
  const inLine = lineWatch()
  const refused: string[] = []
  const ask = (family: string, lane: string) =>
    void source.family(family, lane).catch((error: unknown) => error instanceof FontBusy && refused.push(lane))
  const flooding = catalogued.slice(1)
  for (const { family } of flooding) ask(family, "visitor 198.51.100.9")
  await inLine(flooding.length)
  expect(refused).toHaveLength(flooding.length - 8 - fontLoadsAtOnce)
  ask(catalogued[0]!.family, "visitor 203.0.113.7")
  await inLine(flooding.length + 1)
  expect(refused).not.toContain("visitor 203.0.113.7")
  expect(await source.family("Geist", "visitor 203.0.113.7")).toMatchObject({ ok: true, family: "Geist" })
})
