import type { FontLayout } from "./layout-contract.js"
import type { DictionaryScript } from "./script-fonts.js"

const character = 0
const line = 2

export type Breaker = {
  readonly breaks: FontLayout["breaks"]
  readonly graphemes: (text: string) => readonly number[]
  readonly script: (codepoint: number) => string | undefined
  readonly properties: (codepoint: number) => number
  readonly addDictionary: (script: DictionaryScript, dictionary: WebAssembly.Module) => Promise<void>
}

const breaksUrl = new URL("../wasm/icu-breaks.wasm", import.meta.url)
const dictionaryUrls = {
  burmese: new URL("../wasm/icu-burmese.wasm", import.meta.url),
  khmer: new URL("../wasm/icu-khmer.wasm", import.meta.url),
  lao: new URL("../wasm/icu-lao.wasm", import.meta.url),
  thai: new URL("../wasm/icu-thai.wasm", import.meta.url),
} satisfies Record<DictionaryScript, URL>

export const localDictionaries: readonly DictionaryScript[] =
  breaksUrl.protocol === "file:" ? ["burmese", "khmer", "lao", "thai"] : []

async function compile(asset: URL): Promise<WebAssembly.Module> {
  if (asset.protocol !== "file:")
    return WebAssembly.compileStreaming(fetch(asset, { signal: AbortSignal.timeout(30_000) }))
  const { readFile } = process.getBuiltinModule("node:fs/promises")
  return WebAssembly.compile(await readFile(asset))
}

export const readDictionary = (script: DictionaryScript): Promise<WebAssembly.Module> => compile(dictionaryUrls[script])

const spaceless = /[\p{Script=Khmer}\p{Script=Lao}\p{Script=Myanmar}\p{Script=Thai}]/u

const dictionaryOf: Readonly<Record<string, DictionaryScript>> = {
  Khmr: "khmer",
  Laoo: "lao",
  Mymr: "burmese",
  Thai: "thai",
}

function wasmFunction(value: WebAssembly.ExportValue | undefined): (...args: number[]) => unknown {
  if (typeof value !== "function") throw new Error("Unexpected ICU WASM exports")
  const call = value
  return (...args) => call(...args)
}

export async function loadBreaker(): Promise<Breaker> {
  let memory: WebAssembly.Memory
  const { exports } = await WebAssembly.instantiate(await compile(breaksUrl), {
    env: { emscripten_notify_memory_growth: () => undefined },
    wasi_snapshot_preview1: {
      fd_close: () => 8,
      environ_get: () => 0,
      environ_sizes_get: (count: number, size: number) => {
        const view = new DataView(memory.buffer)
        view.setUint32(count, 0, true)
        view.setUint32(size, 0, true)
        return 0
      },
    },
  })
  if (!(exports.memory instanceof WebAssembly.Memory)) throw new Error("Unexpected ICU WASM memory")
  memory = exports.memory
  wasmFunction(exports._initialize)()
  if (wasmFunction(exports.ad_init)() !== 0) throw new Error("ICU 77 data could not be loaded")
  const open = wasmFunction(exports.ad_breaks)
  const script = wasmFunction(exports.ad_script)
  const properties = wasmFunction(exports.ad_properties)
  const malloc = wasmFunction(exports.malloc)
  const free = wasmFunction(exports.free)
  const encoder = new TextEncoder()

  function breaks(type: number, text: string, locale: string): readonly number[] {
    const tag = encoder.encode(locale + "\0")
    const slots = text.length + 1
    const output = Number(malloc(slots * 6 + tag.length))
    if (output === 0) throw new Error("ICU break allocation failed")
    const input = output + slots * 4
    const language = input + slots * 2
    try {
      const utf16 = new Uint16Array(memory.buffer, input, slots)
      for (let at = 0; at < text.length; at++) utf16[at] = text.charCodeAt(at)
      utf16[text.length] = 0
      new Uint8Array(memory.buffer).set(tag, language)
      const count = Number(open(type, input, text.length, language, output))
      if (count < 0) throw new Error(`ICU break iterator failed (${String(count)})`)
      return Array.from(new Uint32Array(memory.buffer, output, count))
    } finally {
      free(output)
    }
  }

  const graphemeCache = new Map<string, readonly number[]>()
  const lineCache = new Map<string, readonly number[]>()
  const added = new Set<DictionaryScript>()
  const scriptOf = (codepoint: number): string | undefined => {
    const tag = Number(script(codepoint))
    return tag === 0 ? undefined : String.fromCharCode(tag >>> 24, (tag >>> 16) & 255, (tag >>> 8) & 255, tag & 255)
  }
  function lineBreaks(text: string, locale: string): readonly number[] {
    const offsets = breaks(line, text, locale)
    if (added.size === 4 || !spaceless.test(text)) return offsets
    const unread = (at: number) => {
      const dictionary = dictionaryOf[scriptOf(text.charCodeAt(at)) ?? ""]
      return dictionary !== undefined && !added.has(dictionary)
    }
    const startsLine = (at: number) => at > 0 && unread(at - 1) && unread(at) && !/\p{P}/u.test(text.charAt(at))
    const words = Array.from(new Intl.Segmenter("und", { granularity: "word" }).segment(text), ({ index }) => index)
    return [...new Set([...offsets, ...words.filter(startsLine)])].sort((a, b) => a - b)
  }
  function cachedBreaks(type: number, text: string, locale: string) {
    const cache = type === character ? graphemeCache : lineCache
    const key = type === character ? text : locale.length + ":" + locale + text
    const cached = cache.get(key)
    if (cached !== undefined) return cached
    const offsets = type === line ? lineBreaks(text, locale) : breaks(type, text, locale)
    if (text.length <= 4096) {
      if (cache.size >= 64) cache.clear()
      cache.set(key, offsets)
    }
    return offsets
  }
  const graphemes = (text: string) => cachedBreaks(character, text, "und")

  return {
    graphemes,
    breaks: ({ text, locale }) => {
      if (/(?:^|[@;])\s*lw=phrase(?:;|$)/iu.test(locale) || /-u(?:-[a-z0-9]{2,8})*-lw-phrase(?:-|$)/iu.test(locale))
        throw new Error("Phrase line breaking is unavailable")
      return { graphemes: graphemes(text), opportunities: cachedBreaks(line, text, locale) }
    },
    script: scriptOf,
    properties: (codepoint: number) => Number(properties(codepoint)),
    async addDictionary(script, dictionary) {
      await WebAssembly.instantiate(dictionary, { env: { memory } })
      added.add(script)
      lineCache.clear()
    },
  }
}
