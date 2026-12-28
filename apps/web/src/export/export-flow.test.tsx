import { emptyDoom } from "@airdesign/doom"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { useExport, type ExportFlow, type ExportTarget } from "./export-flow"
import { openedAs } from "@/lib/testing/opened-as"
import type { PngFile } from "./slide-pngs"

const pngs = vi.hoisted(() => ({
  made: [] as ((files: readonly PngFile[] | "fonts") => void)[],
  progress: [] as (((progress: { readonly done: number; readonly total: number }) => void) | undefined)[],
  packed: [] as (() => void)[],
  signals: [] as AbortSignal[],
  saved: [] as { readonly name: string; readonly files: readonly string[] }[],
}))

vi.mock("./slide-pngs", async (original) => ({
  ...(await original<typeof import("./slide-pngs")>()),
  slidePngs: (
    _view: unknown,
    slides: readonly { readonly name: string }[],
    _assetUrl: unknown,
    signal: AbortSignal,
    onProgress?: (progress: { readonly done: number; readonly total: number }) => void,
  ) =>
    new Promise((done) => {
      pngs.signals.push(signal)
      pngs.progress.push(onProgress)
      pngs.made.push((files) =>
        done(files === "fonts" ? files : slides.map(({ name }, at) => ({ ...files[at], name }))),
      )
    }),
  pngDownload: (deck: string, _product: unknown, files: readonly PngFile[]) =>
    new Promise((done) => {
      pngs.packed.push(() => done({ blob: undefined, name: `${deck}.zip`, files: files.map(({ name }) => name) }))
    }),
}))
vi.mock("@/lib/save-file", () => ({
  saveFile: (saved: { readonly name: string; readonly files: readonly string[] }) => {
    pngs.saved.push({ name: saved.name, files: saved.files })
  },
}))

let root: Root
let close: () => void
let flow: ExportFlow

const target: ExportTarget = {
  name: "Plan",
  live: { view: () => emptyDoom, subscribe: () => () => undefined },
  slides: ["s:1", "s:2", "s:3"] as unknown as ExportTarget["slides"],
  current: 0,
  skipped: [false, false, false],
  assetUrl: () => undefined,
}

function Harness({ slides = target.slides, load }: Partial<Pick<ExportTarget, "slides" | "load">>) {
  flow = useExport({ ...target, slides, ...(load === undefined ? {} : { load }) })
  return null
}

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>")
  close = () => window.close()
  for (const [key, value] of Object.entries({ window, document: window.document, IS_REACT_ACT_ENVIRONMENT: true }))
    vi.stubGlobal(key, value)
  const host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root.render(openedAs("deck", <Harness />)))
})

afterAll(async () => {
  await act(async () => root.unmount())
  close()
  vi.unstubAllGlobals()
})

const run = () => flow.control.printing?.run ?? -1

it("marks each finished export once, until dismissed", async () => {
  expect(flow.exported).toBe(false)
  await act(async () => flow.control.print())
  expect(flow.exported).toBe(false)
  await act(async () => flow.control.printed(run(), false))
  expect(flow.exported).toBe(true)
  await act(async () => flow.dismissExported())
  expect(flow.exported).toBe(false)
  await act(async () => flow.control.print())
  await act(async () => flow.control.printed(run(), false))
  expect(flow.exported).toBe(true)
})

it("does not mark an export that failed", async () => {
  await act(async () => flow.dismissExported())
  await act(async () => flow.control.print())
  await act(async () => flow.control.fail(run(), "paint"))
  expect(flow.exported).toBe(false)
})

const png = { name: "", bytes: new Uint8Array() }

it("saves PNGs of the chosen slides in one ZIP, closes the dialog and says it exported", async () => {
  await act(async () => flow.dismissExported())
  await act(async () => flow.control.openDialog("export"))
  await act(async () => flow.control.setChoice({ ...flow.control.choice, format: "png" }))
  await act(async () => flow.control.print())
  expect(flow.control.printing?.format).toBe("png")
  expect(flow.control.progress).toEqual({ done: 0, total: 3 })
  await act(async () => pngs.progress.at(-1)?.({ done: 2, total: 3 }))
  expect(flow.control.progress).toEqual({ done: 2, total: 3 })
  await act(async () => pngs.made.at(-1)?.([png, png, png]))
  await act(async () => pngs.packed.at(-1)?.())
  expect(pngs.saved.at(-1)).toEqual({ name: "Plan.zip", files: ["Plan 1.png", "Plan 2.png", "Plan 3.png"] })
  expect(flow.control.open).toBe(false)
  expect(flow.control.printing).toBeNull()
  expect(flow.control.progress).toBeNull()
  expect(flow.exported).toBe(true)
})

it("keeps PNG chosen the next time the dialog opens", async () => {
  await act(async () => flow.control.openDialog("export"))
  expect(flow.control.choice.format).toBe("png")
})

it("says a font failed and saves nothing when a slide cannot paint its fonts", async () => {
  await act(async () => flow.dismissExported())
  const saved = pngs.saved.length
  await act(async () => flow.control.print())
  await act(async () => pngs.made.at(-1)?.("fonts"))
  expect(flow.failed).toBe("fonts")
  expect(pngs.saved).toHaveLength(saved)
  expect(flow.exported).toBe(false)
})

it("stops painting and saves nothing once the person cancels", async () => {
  await act(async () => flow.control.openDialog("export"))
  const saved = pngs.saved.length
  await act(async () => flow.control.print())
  await act(async () => flow.control.close())
  expect(pngs.signals.at(-1)?.aborted).toBe(true)
  await act(async () => pngs.made.at(-1)?.([png, png, png]))
  expect(pngs.saved).toHaveLength(saved)
  expect(flow.exported).toBe(false)
  expect(flow.failed).toBe(false)
})

it("saves nothing when the person cancels while the files are being zipped", async () => {
  await act(async () => flow.control.openDialog("export"))
  const saved = pngs.saved.length
  await act(async () => flow.control.print())
  await act(async () => pngs.made.at(-1)?.([png, png, png]))
  await act(async () => flow.control.close())
  await act(async () => pngs.packed.at(-1)?.())
  expect(pngs.saved).toHaveLength(saved)
  expect(flow.exported).toBe(false)
})

it("starts PowerPoint from a deck", async () => {
  await act(async () => flow.control.openDialog("export", "pptx"))
  await act(async () => flow.control.print())
  expect(flow.control.printing?.format).toBe("pptx")
  await act(async () => flow.control.close())
})

it("never starts PowerPoint from a page, whether it was kept, asked for, chosen or tried again", async () => {
  await act(async () => root.render(openedAs("page", <Harness />)))
  const starts = async (run: () => void) => {
    await act(async () => run())
    const format = flow.control.printing?.format
    await act(async () => flow.control.close())
    return format
  }
  expect(await starts(() => flow.tryAgain())).toBe("pdf")
  await act(async () => flow.control.openDialog("export", "pptx"))
  expect(flow.control.choice.format).toBe("pdf")
  expect(await starts(() => flow.control.print())).toBe("pdf")
  await act(async () => flow.control.setChoice({ ...flow.control.choice, format: "pptx" }))
  expect(await starts(() => flow.control.print())).toBe("pdf")
})

it("tries a page's failed PNG again as a PNG", async () => {
  await act(async () => flow.control.openDialog("export", "png"))
  await act(async () => flow.control.print())
  await act(async () => pngs.made.at(-1)?.("fonts"))
  expect(flow.failed).toBe("fonts")
  await act(async () => flow.tryAgain())
  expect(flow.control.printing?.format).toBe("png")
  await act(async () => flow.control.close())
  await act(async () => root.render(openedAs("deck", <Harness />)))
})

it("exports the same pages again, whatever the dialog now holds, and asks once none of them are left", async () => {
  const [one, two, three] = target.slides
  const pages = (slides: ExportTarget["slides"]) =>
    act(async () => root.render(openedAs("page", <Harness slides={slides} />)))
  const again = async () => {
    await act(async () => flow.exportAgain())
    return flow.control.printing && { format: flow.control.printing.format, slides: flow.control.printing.slides }
  }
  await pages(target.slides)
  await act(async () => flow.control.openDialog("export", "pdf"))
  await act(async () => flow.control.setChoice({ format: "pdf", slides: "range", from: "2", to: "3" }))
  await act(async () => flow.control.print())
  await act(async () => flow.control.ready(run()))
  await act(async () => flow.control.printed(run(), false))
  await act(async () => flow.control.openDialog("share", "png"))
  await act(async () => flow.control.close())

  expect(await again()).toEqual({ format: "pdf", slides: [two, three] })
  await act(async () => flow.control.fail(run(), "paint"))
  await act(async () => flow.tryAgain())
  expect(flow.control.printing).toMatchObject({ format: "pdf", slides: [two, three] })
  await act(async () => flow.control.close())
  await pages([one!, two!])
  expect(await again()).toEqual({ format: "pdf", slides: [two] })
  await act(async () => flow.control.close())
  await pages([one!])
  expect(await again()).toBeNull()
  expect({ open: flow.control.open, tab: flow.control.tab }).toEqual({ open: true, tab: "export" })
  await act(async () => flow.control.close())
  await act(async () => root.render(openedAs("deck", <Harness />)))
})

it("waits for drawings still loading before it prints, and stops when the person closes the dialog", async () => {
  let done = (_loaded: boolean) => {}
  const load = () => new Promise<boolean>((resolve) => (done = resolve))
  await act(async () => root.render(openedAs("deck", <Harness load={load} />)))
  await act(async () => flow.control.setChoice({ ...flow.control.choice, format: "pdf" }))
  await act(async () => flow.control.print())
  expect(flow.control.printing?.loading).toBe(true)
  await act(async () => done(true))
  expect(flow.control.printing).toMatchObject({ format: "pdf" })
  expect(flow.control.printing?.loading).toBeUndefined()
  await act(async () => flow.control.print())
  await act(async () => flow.control.close())
  await act(async () => done(true))
  expect(flow.control.printing).toBeNull()
  await act(async () => flow.control.print())
  await act(async () => done(false))
  expect([flow.control.printing, flow.failed]).toEqual([null, "drawings"])
})

it("stops painting when the editor closes mid-export", async () => {
  await act(async () => flow.control.openDialog("export"))
  await act(async () => flow.control.print())
  const signal = pngs.signals.at(-1)
  await act(async () => root.unmount())
  expect(signal?.aborted).toBe(true)
})
