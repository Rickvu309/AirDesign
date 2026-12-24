import type { Product } from "@airdesign/doom"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { slideSkipCopy } from "@/copy/slide-list-copy"

type Fs = {
  readdirSync(path: string, options: { recursive: true; encoding: "utf8" }): readonly string[]
  readFileSync(path: string, encoding: "utf8"): string
}
type Opened = { product: Product; read: boolean }

const spoken = [
  "aria-label",
  "aria-description",
  "aria-roledescription",
  "aria-valuetext",
  "title",
  "placeholder",
  "alt",
]

const otherNoun = {
  deck: /(?<!off-|reload the )\bpages?\b/i,
  page: /\b(?:deck|slide)s?\b/i,
} as const satisfies Record<Product, RegExp>

const saidLater = new Set<string>([slideSkipCopy.skip])

async function sampleSources(): Promise<readonly string[]> {
  const fsName = "node:fs"
  const fs = (await import(fsName)) as Fs
  const folder = new URL("../", import.meta.url).pathname
  return fs
    .readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => /^samples\/.*\.ts$|-samples?\.tsx?$/.test(file))
    .map((file) => fs.readFileSync(`${folder}${file}`, "utf8"))
}

function samplesOf(sources: readonly string[]) {
  const samples = sources
    .flatMap((source) => [...source.matchAll(/"([^"\n]+)"|`([^`$\n]+)`/g)].map((match) => match[1] ?? match[2] ?? ""))
    .filter((words) => words.includes(" "))
  const sentences = samples
    .filter((words) => words.split(" ").length > 2)
    .map((words) => words.replace(/\.$/, ""))
    .toSorted((a, b) => b.length - a.length)
  return (words: string): string => {
    const wrapped =
      /^[a-z]/.test(words) && sentences.some((sentence) => sentence.includes(words.trim().replace(/\.$/, "")))
    if (wrapped || samples.includes(words)) return ""
    return sentences.reduce((left, sentence) => left.replace(sentence, ""), words)
  }
}

function wordsIn(root: Element): readonly string[] {
  const words = new Set<string>()
  for (const element of [root, ...root.querySelectorAll("*")]) {
    if (element.tagName === "STYLE") continue
    for (const name of spoken) words.add(element.getAttribute(name) ?? "")
    for (const child of element.childNodes) if (child.nodeType === Node.TEXT_NODE) words.add(child.textContent ?? "")
  }
  return [...words]
}

async function browser() {
  const jsdomName = "jsdom"
  const { JSDOM } = (await import(jsdomName)) as {
    JSDOM: new (
      html: string,
      options: { url: string; pretendToBeVisual: boolean },
    ) => { readonly window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/",
    pretendToBeVisual: true,
  })
  for (const name of Object.getOwnPropertyNames(window))
    if (!(name in globalThis)) vi.stubGlobal(name, (window as unknown as Record<string, unknown>)[name])
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  const missing = {
    ResizeObserver: Observer,
    IntersectionObserver: Observer,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  }
  Object.assign(window, missing)
  Object.assign(window.Element.prototype, { scrollTo() {}, scrollIntoView() {} })
  for (const [name, value] of Object.entries({ ...missing, window, IS_REACT_ACT_ENVIRONMENT: true }))
    vi.stubGlobal(name, value)
}

export async function checkScreens(product: Product, opened: Opened) {
  const withoutSample = samplesOf(await sampleSources())
  await browser()
  const { screens } = await import("@/screen-routes")
  const { createRoot } = await import("react-dom/client")
  let checked = 0

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it.each(Object.entries(screens))("%s", async (_, Screen) => {
    opened.read = false
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    await act(async () => root.render(<Screen />))
    for (let turn = 0; turn < 4; turn += 1) await act(async () => new Promise((resolve) => setTimeout(resolve, 5)))
    const words = wordsIn(document.body)
    await act(async () => root.unmount())
    host.remove()
    if (!opened.read) return
    checked += 1
    expect(words.filter((each) => !saidLater.has(each) && otherNoun[product].test(withoutSample(each)))).toEqual([])
  })

  it("opened a file on most of the editor's screens", () => {
    expect(checked).toBeGreaterThanOrEqual(52)
  })
}
