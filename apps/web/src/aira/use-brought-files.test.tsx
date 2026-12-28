import { act, useEffect } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { useAiraFiles } from "@/aira/use-aira-files"
import { useBroughtFiles } from "@/aira/use-brought-files"

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", window)
vi.stubGlobal("document", window.document)
vi.stubGlobal("HTMLElement", window.HTMLElement)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const recording = new File([new Uint8Array(5_120)], "Kite demo.mov", { type: "video/quicktime" })
const brief = new File(["Make it quick"], "Brief.txt", { type: "text/plain" })
const settled = () => act(async () => new Promise((resolve) => setTimeout(resolve)))

type Brought = ReturnType<typeof useBroughtFiles>

function box(ready = true) {
  let kept = (_: string | undefined) => {}
  const take = vi.fn()
  const record = vi.fn(() => new Promise<string | undefined>((resolve) => (kept = resolve)))
  const photos = { take, record, coming: false }
  const lost = vi.fn()
  const result = {} as { current: { attached: ReturnType<typeof useAiraFiles>; brought: Brought } }
  function Box() {
    const attached = useAiraFiles([], () => {})
    const brought = useBroughtFiles(photos, attached, ready, lost)
    useEffect(() => {
      result.current = { attached, brought }
    })
    return null
  }
  act(() => createRoot(window.document.createElement("div")).render(<Box />))
  return { result, take, record, lost, keep: (told: string | undefined) => act(async () => kept(told)) }
}

it("a recording holds the message until it is kept, then goes along with what Aira needs to read it", async () => {
  const { result, take, record, lost, keep } = box()
  await act(async () => result.current.brought.attach([recording]))
  expect(record).toHaveBeenCalledWith(recording)
  expect(take).toHaveBeenCalledWith([], lost)
  expect(result.current.brought.coming).toBe(true)
  await act(async () => result.current.brought.attach([brief]))
  await keep("Read it with recording().")
  await settled()
  expect(result.current.brought.coming).toBe(false)
  expect(result.current.attached.files).toMatchObject([
    { details: { name: "Brief.txt" } },
    {
      details: { name: "Kite demo.mov", bytes: 5_120, kind: "document" },
      source: { title: "Kite demo.mov", source: { data: "Read it with recording()." } },
    },
  ])
  expect(result.current.attached.error).toBeUndefined()
  expect(lost).not.toHaveBeenCalled()
})

it("a recording that couldn't be kept leaves the message as it was, and lets go of a message that waits", async () => {
  const { result, lost, keep } = box()
  await act(async () => result.current.brought.attach([recording]))
  await keep(undefined)
  expect(result.current.brought.coming).toBe(false)
  expect(lost).toHaveBeenCalledOnce()
  expect(result.current.attached.files).toEqual([])
})

it("takes no recording while Aira can't take a message", async () => {
  const { result, record } = box(false)
  await act(async () => result.current.brought.attach([recording]))
  expect(record).not.toHaveBeenCalled()
})
