import { readFile } from "node:fs/promises"
import { expect, test, vi } from "vitest"
import { createFontLayout } from "./layout.js"
import { LayoutFaces } from "./layout-faces.js"
import { dictionariesFor, fontRevision, loadFontLayout, servedFontName, servedLayout } from "./index.js"

const narrow = new URL("../../../apps/api/fonts/LiberationSansNarrow-Regular.ttf", import.meta.url)

test("starts again after a failed WASM initialization", async () => {
  const instantiate = vi.spyOn(WebAssembly, "instantiate")
  instantiate.mockRejectedValueOnce(new Error("WASM unavailable"))
  try {
    await expect(loadFontLayout()).rejects.toThrow("WASM unavailable")
    await expect(loadFontLayout()).resolves.toHaveProperty("shapeLine")
  } finally {
    instantiate.mockRestore()
  }
})

test("shapes loaded faces with UTF-16 clusters and reports missing clusters", async () => {
  const layout = await createFontLayout()
  const face = await layout.prepareFace({
    revision: fontRevision,
    key: "narrow",
    axes: {},
    read: () => readFile(narrow),
  })
  const shape = (text: string, tracking: number) => {
    const range = { start: 0, end: text.length }
    return layout.shapeLine({
      paragraph: {
        text,
        locale: "en-US",
        direction: "ltr",
        runs: [{ range, faces: [face], size: 44, tracking }],
        sourceOffsetByTextOffset: Array.from({ length: text.length + 1 }, (_, at) => at),
      },
      range,
      lineEnding: "plain",
    })
  }
  const plain = shape("AV", 0)
  const tracked = shape("AV", 0.25)
  expect(plain).toMatchObject({ kind: "shaped", glyphs: [{ cluster: 0 }, { cluster: 1 }] })
  expect(plain.kind === "shaped" && tracked.kind === "shaped" && tracked.advance - plain.advance).toBe(0.5)
  expect(shape("A🫠", 0)).toEqual({ kind: "unserved", range: { start: 1, end: 3 } })
})

test("aliases and concurrent prepares share the same file across variation requests", async () => {
  const layout = await createFontLayout()
  const alias = servedFontName("Arial Narrow")
  expect(alias).toBe(servedFontName("Liberation Sans Narrow"))
  if (alias === undefined) throw new Error("Missing served font alias")
  let reads = 0
  const read = () => {
    reads++
    return readFile(narrow)
  }
  const asset = { revision: fontRevision, key: alias, read }
  const [one, two] = await Promise.all([
    layout.prepareFace({ ...asset, axes: { wght: 400 } }),
    layout.prepareFace({ ...asset, axes: { wght: 700 } }),
  ])
  expect(reads).toBe(1)
  expect(one.sha256).toBe(two.sha256)
  const third = await layout.prepareFace({ ...asset, key: "distinct-key-for-narrow", axes: {} })
  expect(reads).toBe(2)
  expect(third.sha256).toBe(one.sha256)
  expect(layout.cache().faces).toBe(1)
})

test("shapes across adjacent run boundaries with separately prepared faces", async () => {
  const layout = await createFontLayout()
  const asset = { revision: fontRevision, key: "narrow", axes: {}, read: () => readFile(narrow) }
  const first = await layout.prepareFace(asset)
  const second = await layout.prepareFace(asset)
  const text = "AVATAR office"
  const range = { start: 0, end: text.length }
  const style = { size: 44, tracking: 0 }
  const shape = (runs: Parameters<typeof layout.shapeLine>[0]["paragraph"]["runs"]) =>
    layout.shapeLine({
      paragraph: {
        text,
        locale: "en-US",
        direction: "ltr",
        runs,
        sourceOffsetByTextOffset: Array.from({ length: text.length + 1 }, (_, at) => at),
      },
      range,
      lineEnding: "plain",
    })
  const whole = shape([{ ...style, range, faces: [first] }])
  expect(whole.kind).toBe("shaped")
  expect(
    shape([
      { ...style, range: { start: 0, end: 1 }, faces: [first] },
      { ...style, range: { start: 1, end: text.length }, faces: [second] },
    ]),
  ).toEqual(whole)
  const fallback = await layout.prepareFace({
    ...asset,
    key: "geist",
    read: () => readFile(new URL("../../../apps/api/fonts/Geist[wght].ttf", import.meta.url)),
  })
  const differentStack = shape([
    { ...style, range: { start: 0, end: 1 }, faces: [first] },
    { ...style, range: { start: 1, end: text.length }, faces: [second, fallback] },
  ])
  expect(
    differentStack.kind === "shaped" && whole.kind === "shaped" && differentStack.advance - whole.advance,
  ).toBeGreaterThan(2)
})

test("reads a second face while the first face is still loading", async () => {
  const layout = await createFontLayout()
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  const slow = layout.prepareFace({
    revision: fontRevision,
    key: "slow-narrow",
    axes: {},
    read: async () => {
      await held
      return readFile(narrow)
    },
  })
  const read = vi.fn(() => readFile(narrow))
  const fast = layout.prepareFace({ revision: fontRevision, key: "fast-narrow", axes: {}, read })
  await Promise.resolve()
  try {
    expect(read).toHaveBeenCalledOnce()
  } finally {
    release()
    await Promise.all([slow, fast])
  }
})

test.each([
  [
    "two seconds after storage failed",
    2_000,
    "unavailable",
    async (): Promise<Uint8Array<ArrayBuffer>> => {
      throw new Error("unavailable")
    },
  ],
  ["a minute after the file came back empty", 60_000, "byte budget", async () => new Uint8Array()],
] as const)("reads a face again %s three times", async (_when, wait, why, fail) => {
  const layout = await loadFontLayout()
  const read = vi.fn<() => Promise<Uint8Array<ArrayBuffer>>>(fail)
  const asset = { revision: `failed-${String(wait)}`, key: "narrow", axes: {}, read }
  vi.useFakeTimers({ toFake: ["Date"] })
  try {
    for (let attempt = 0; attempt < 3; attempt++) await expect(layout.prepareFace(asset)).rejects.toThrow(why)
    read.mockImplementation(() => readFile(narrow))
    vi.setSystemTime(Date.now() + wait - 1)
    await expect(layout.prepareFace(asset)).rejects.toThrow("read limit")
    expect(read).toHaveBeenCalledTimes(3)
    vi.setSystemTime(Date.now() + 1)
    await expect(layout.prepareFace(asset)).resolves.toHaveProperty("sha256")
    expect(read).toHaveBeenCalledTimes(4)
  } finally {
    vi.useRealTimers()
  }
})

test.each(["ja-u-lw-phrase", "ja@lw=phrase", "ja-u-lb-loose-lw-phrase"])(
  "refuses phrase breaking in %s",
  async (locale) => {
    const layout = await loadFontLayout()
    expect(() => layout.breaks({ text: "東京都美術館", locale })).toThrow("Phrase")
  },
)

test("loads one layout engine and shares its cache across callers", async () => {
  const [first, second] = await Promise.all([createFontLayout(), createFontLayout()])
  expect(second).toBe(first)
})

test("flows served text around URLs, spaces and discretionary hyphens", async () => {
  const layout = await loadFontLayout()
  const face = await layout.prepareFace({
    revision: fontRevision,
    key: "geist",
    axes: {},
    read: () => readFile(new URL("../../../apps/api/fonts/Geist[wght].ttf", import.meta.url)),
  })
  const flow = (text: string, width: number) =>
    layout.flow({
      paragraph: {
        text,
        locale: "und",
        direction: "auto",
        sourceOffsetByTextOffset: [],
        runs: [{ range: { start: 0, end: text.length }, size: 44, tracking: 0, faces: [face] }],
      },
      width,
      emergency: true,
      twoLines: false,
      missingFace: face,
    })
  const url = "https://example.com/one/two/three"
  expect(flow(url, 110)?.lines.map(({ range }) => range)).toEqual([{ start: 0, end: url.length }])
  const soft = flow("soft\u00adhy", 110)
  expect(soft?.lines).toMatchObject([
    { range: { start: 0, end: 5 }, display: "soft-" },
    { range: { start: 5, end: 7 } },
  ])
  expect(flow("a  b", 38)?.lines.map(({ range }) => range)).toEqual([
    { start: 0, end: 3 },
    { start: 3, end: 4 },
  ])
  expect(flow("a🫠b", Infinity)?.lines[0]?.display).toBe("a?\u2060b")
})

test("moves a word down so a pretty paragraph's last line never holds one word alone", async () => {
  const layout = await loadFontLayout()
  const face = await layout.prepareFace({
    revision: fontRevision,
    key: "geist",
    axes: {},
    read: () => readFile(new URL("../../../apps/api/fonts/Geist[wght].ttf", import.meta.url)),
  })
  const text = "Sent to your bank account on the first working day of every month"
  const flow = (width: number, pretty: boolean) =>
    layout.flow({
      paragraph: {
        text,
        locale: "und",
        direction: "auto",
        sourceOffsetByTextOffset: [],
        runs: [{ range: { start: 0, end: text.length }, size: 44, tracking: 0, faces: [face] }],
      },
      width,
      emergency: true,
      twoLines: false,
      pretty,
      missingFace: face,
    })!
  const lastWords = (width: number, pretty: boolean) => {
    const { range } = flow(width, pretty).lines.at(-1)!
    return text.slice(range.start, range.end).trim().split(" ").length
  }
  const lone = Array.from({ length: 120 }, (_, at) => 300 + at * 10).filter((width) => lastWords(width, false) === 1)
  expect(lone.length).toBeGreaterThan(0)
  for (const width of lone) {
    expect(lastWords(width, true), `${String(width)} px`).toBe(2)
    for (const line of flow(width, true).lines) expect(line.advance).toBeLessThanOrEqual(width)
    expect(flow(width, true).lines).toHaveLength(flow(width, false).lines.length)
  }
})

test("keeps pinned faces above the soft budget and admits more only after a pin is released", async () => {
  await loadFontLayout()
  const bytes = await readFile(narrow)
  const size = bytes.byteLength
  const files = new LayoutFaces(size, 2 * size)
  const revision = (n: number) => String(n)
  const prepare = (n: number, onEvict = () => {}) =>
    files.prepare({ revision: revision(n), key: "test-file", axes: {}, read: async () => bytes, onEvict })
  const unpinFirst = files.pin(revision(1), "test-file")
  const unpinSecond = files.pin(revision(2), "test-file")
  const unpinThird = files.pin(revision(3), "test-file")
  const evicted = vi.fn()
  const one = await prepare(1, evicted)
  const two = await prepare(2)
  expect(files.cache().bytes).toBe(2 * size)
  await expect(prepare(3)).rejects.toThrow("Pinned faces exceed the hard cap")
  expect(files.has(one)).toBe(true)
  expect(files.has(two)).toBe(true)
  expect(evicted).not.toHaveBeenCalled()
  unpinFirst()
  const three = await prepare(3)
  expect(files.has(one)).toBe(false)
  expect(files.has(two)).toBe(true)
  expect(files.has(three)).toBe(true)
  expect(evicted).toHaveBeenCalledOnce()
  unpinSecond()
  unpinThird()
})

test("admits an export face ahead of a filmstrip face under the pinned cap", async () => {
  await loadFontLayout()
  const bytes = await readFile(narrow)
  const files = new LayoutFaces(bytes.byteLength, 2 * bytes.byteLength)
  const prepare = (key: string) => files.prepare({ revision: key, key, axes: {}, read: async () => bytes })
  files.pin("filmstrip", "filmstrip", 0)
  files.pin("canvas", "canvas", 1)
  files.pin("export", "export", 2)
  const thumb = await prepare("filmstrip")
  const canvas = await prepare("canvas")
  const printed = await prepare("export")
  expect(files.has(thumb)).toBe(false)
  expect(files.has(canvas)).toBe(true)
  expect(files.has(printed)).toBe(true)
  expect(files.cache().bytes).toBe(2 * bytes.byteLength)
})

test("infers one Han language from every text in a deck", async () => {
  const { hanLanguage } = await import("./script-fonts.js")
  for (const title of ["東京本社", "営業報告", "市場概況", "業績報告", "営業利益", "売上高", "社外秘", "42億円"])
    expect(hanLanguage([title]), title).toBe("und")
  for (const title of ["繁體中文", "臺灣經濟展望", "營業報告", "鬱鬱蔥蔥"])
    expect(hanLanguage([title]), title).toBe("zh-Hant")
  for (const title of ["市场概况", "营业报告", "收入同比增长"]) expect(hanLanguage([title]), title).toBe("und")
  expect(hanLanguage(["市场概况", "收入"])).toBe("und")
  expect(hanLanguage(["市場概況", "売上高", "まとめ"])).toBe("ja")
  expect(hanLanguage(["繁體中文", "시장"])).toBe("ko")
  expect(hanLanguage(["鬱鬱蔥蔥"])).toBe("zh-Hant")
  expect(hanLanguage(["繁體中文", "시장", "まとめ"])).toBe("ja")
})

test("looks up a ready face once while shaping a line", async () => {
  const layout = await loadFontLayout()
  const face = await layout.prepareFace({
    revision: fontRevision,
    key: "narrow",
    axes: {},
    read: () => readFile(narrow),
  })
  const text = "AVATAR office"
  const range = { start: 0, end: text.length }
  const lookup = vi.spyOn(LayoutFaces.prototype, "font")
  try {
    const line = layout.shapeLine({
      paragraph: {
        text,
        locale: "en-US",
        direction: "ltr",
        runs: [{ range, faces: [face], size: 44, tracking: 0 }],
        sourceOffsetByTextOffset: Array.from({ length: text.length + 1 }, (_, at) => at),
      },
      range,
      lineEnding: "plain",
    })
    expect(line.kind).toBe("shaped")
    expect(lookup).toHaveBeenCalledTimes(1)
  } finally {
    lookup.mockRestore()
  }
})

test("a waiting face preserves the served runs in the same paragraph", async () => {
  const layout = await loadFontLayout()
  const ready = await layout.prepareFace({
    revision: fontRevision,
    key: "geist-for-pending",
    axes: { wght: 600 },
    read: () => readFile(new URL("../../../apps/api/fonts/Geist[wght].ttf", import.meta.url)),
  })
  const fallback = await layout.prepareFace({
    revision: fontRevision,
    key: "narrow-for-pending",
    axes: {},
    read: () => readFile(narrow),
  })
  const measure = (text: string, italic: boolean) =>
    servedLayout(
      layout,
      {
        text,
        runs: [
          { range: { start: 0, end: 6 }, font: "Inter", size: 40, tracking: 0, bold: false, italic: false },
          { range: { start: 6, end: text.length }, font: "Inter", size: 40, tracking: 0, bold: false, italic },
        ],
        width: Infinity,
        emergency: false,
        twoLines: false,
      },
      "ja",
      (request) => {
        if (request.italic || request.family === "Noto Sans JP") return undefined
        return request.family === "Inter" ? ready : fallback
      },
    )

  for (const result of [measure("Hello X", true), measure("Hello 東京", false)]) {
    expect(result).toMatchObject({
      pending: true,
      lines: [
        {
          faces: [
            { range: { start: 0, end: 6 }, face: ready },
            { range: { start: 6, end: expect.any(Number) }, face: fallback },
          ],
        },
      ],
    })
    expect(result?.lines[0]?.display).toBeUndefined()
  }
})

test("sets tabular figures at one width when the run asks and the font has them", async () => {
  const layout = await createFontLayout()
  const geist = await layout.prepareFace({
    revision: fontRevision,
    key: "geist-figures",
    axes: {},
    read: () => readFile(new URL("../../../apps/api/fonts/Geist[wght].ttf", import.meta.url)),
  })
  const advance = (text: string, figures?: "tabular") => {
    const range = { start: 0, end: text.length }
    const line = layout.shapeLine({
      paragraph: {
        text,
        locale: "en-US",
        direction: "ltr",
        runs: [{ range, faces: [geist], size: 44, tracking: 0, ...(figures === undefined ? {} : { figures }) }],
        sourceOffsetByTextOffset: Array.from({ length: text.length + 1 }, (_, at) => at),
      },
      range,
      lineEnding: "plain",
    })
    if (line.kind !== "shaped") throw new Error("unshaped")
    return line.advance
  }
  expect(advance("1111")).not.toBe(advance("0000"))
  expect(advance("1111", "tabular")).toBe(advance("0000", "tabular"))
})

const scripts = [
  { script: "burmese", text: "မြန်မာဘာသာစကားသည်အရေးကြီးသည်", ends: [0, 10, 14, 17, 25, 28] },
  { script: "khmer", text: "ភាសាខ្មែរមានប្រវត្តិយូរអង្វែង", ends: [0, 9, 12, 20, 29] },
  { script: "lao", text: "ພາສາລາວເປັນພາສາທາງການ", ends: [0, 4, 7, 11, 15, 21] },
  { script: "thai", text: "กำไรเพิ่มขึ้นที่สำคัญ", ends: [0, 4, 9, 13, 16, 21] },
] as const

test("text names only the dictionaries its scripts need", () => {
  expect(dictionariesFor("Revenue 42% · Tiếng Việt, 東京都, 안녕하세요, مرحبا, नमस्ते 🫠")).toEqual([])
  for (const { script, text } of scripts) expect(dictionariesFor(`Revenue ${text}`)).toEqual([script])
  expect(dictionariesFor(scripts.map(({ text }) => text).join(" "))).toEqual(scripts.map(({ script }) => script))
})

test("until its dictionary arrives, text breaks where the browser finds words", async () => {
  vi.resetModules()
  const { createFontLayout } = await import("./layout.js")
  const layout = await createFontLayout([])
  const endsOf = (text: string) => layout.breaks({ text, locale: "und" }).opportunities
  const segment = vi.spyOn(Intl.Segmenter.prototype, "segment").mockImplementation((input) => {
    const words = [0, 5].map((index) => ({ index, input, segment: "" }))
    return Object.assign(words, { containing: () => words[0]! })
  })
  try {
    for (const { text } of scripts) expect(endsOf(text)).toEqual([0, 5, text.length])
    expect(endsOf("Revenue")).toEqual([0, 7])
    for (const [at, { script }] of scripts.entries()) {
      expect(await createFontLayout([script])).toBe(layout)
      for (const [other, { text, ends }] of scripts.entries())
        expect(endsOf(text)).toEqual(other <= at ? ends : [0, 5, text.length])
    }
  } finally {
    segment.mockRestore()
  }
})

test("no line starts with a sentence mark while a dictionary is on its way", async () => {
  vi.resetModules()
  const { createFontLayout } = await import("./layout.js")
  const layout = await createFontLayout([])
  for (const text of ["မြန်မာဘာသာစကားသည်၊အရေးကြီးသည်။", "ភាសាខ្មែរ៖មានប្រវត្តិ។យូរអង្វែង៕"]) {
    const { opportunities } = layout.breaks({ text, locale: "und" })
    expect(opportunities.length).toBeGreaterThan(4)
    expect(opportunities.filter((at) => /[၊။។៕៖]/u.test(text.charAt(at)))).toEqual([])
  }
})

test("a dictionary that failed to load is read again", async () => {
  vi.resetModules()
  const { createFontLayout } = await import("./layout.js")
  const layout = await createFontLayout([])
  const compile = vi.spyOn(WebAssembly, "compile").mockRejectedValueOnce(new Error("offline"))
  try {
    await expect(createFontLayout(["thai"])).rejects.toThrow("offline")
    await expect(createFontLayout(["thai"])).resolves.toBe(layout)
  } finally {
    compile.mockRestore()
  }
  expect(layout.breaks({ text: scripts[3].text, locale: "und" }).opportunities).toEqual(scripts[3].ends)
})

test("on disk every dictionary comes with the engine", async () => {
  const layout = await loadFontLayout()
  for (const { text, ends } of scripts) expect(layout.breaks({ text, locale: "und" }).opportunities).toEqual(ends)
})
