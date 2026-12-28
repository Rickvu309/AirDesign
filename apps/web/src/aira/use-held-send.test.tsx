import { act, createRef, useEffect, useRef, useState } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { useAiraRemote, type AiraRemote } from "@/aira/aira-remote"
import { useHeldSend } from "@/aira/use-held-send"

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", window)
vi.stubGlobal("document", window.document)
vi.stubGlobal("HTMLElement", window.HTMLElement)
vi.stubGlobal("requestAnimationFrame", (run: () => void) => setTimeout(run))
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

function box() {
  const remote = createRef<AiraRemote>()
  const sent = vi.fn()
  const result = {} as { current: { draft: string; hold: (text: string) => void; arrived: () => void } }
  function Box() {
    const [draft, setDraft] = useState("Use this picture")
    const [coming, setComing] = useState(true)
    const { hold, release } = useHeldSend(coming, sent)
    const field = useRef(null)
    const none = vi.fn()
    useAiraRemote(remote, {
      ask: none,
      attach: none,
      release,
      setDraft,
      field,
      stop: none,
      ready: none,
      takeBack: none,
    })
    useEffect(() => {
      result.current = { draft, hold, arrived: () => setComing(false) }
    })
    return null
  }
  act(() => createRoot(window.document.createElement("div")).render(<Box />))
  const settle = async (run: () => void) => {
    act(run)
    await act(async () => new Promise((resolve) => setTimeout(resolve)))
  }
  return { remote, sent, result, settle }
}

it("sends a message that waited for its picture once the picture is there", async () => {
  const { sent, result, settle } = box()
  await settle(() => result.current.hold("Use this picture"))
  expect(sent).not.toHaveBeenCalled()
  await settle(() => result.current.arrived())
  expect(sent).toHaveBeenCalledExactlyOnceWith("Use this picture")
})

it("keeps a waiting message in the box once other words are written into it", async () => {
  const { remote, sent, result, settle } = box()
  await settle(() => result.current.hold("Use this picture"))
  await settle(() => remote.current?.write("Calm the flashes"))
  await settle(() => result.current.arrived())
  expect(sent).not.toHaveBeenCalled()
  expect(result.current.draft).toBe("Use this picture\n\nCalm the flashes")
})
