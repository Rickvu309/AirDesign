import { act } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterAll, describe, expect, it, vi } from "vitest"
import { shareGateCopy } from "@/copy/share-gate-copy"
import { loadShareGate } from "./share-gate-load"
import { ShareGateView, type GateShown } from "./share-gate-page"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>", {
  url: "https://app.example/s/deck1",
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)
const { createRoot } = await import("react-dom/client")
const { ShareGatePage } = await import("./share-gate-page")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

const signIn = "/sign-in?next=%2Fs%2Fdeck1"
const page = (gate: GateShown) => renderToStaticMarkup(<ShareGateView gate={gate} signIn={signIn} />)
const href = `href="${signIn.replace("?", "\\?")}"`

describe("the share gate", () => {
  it("names the deck and its owner and asks to sign up to edit", () => {
    const html = page({ ok: true, name: "Q3 board review", owner: "Ada Lindqvist", role: "can-edit" })
    expect(html).toContain('data-share-gate="can-edit"')
    expect(html).toMatch(/<h1[^>]*>Q3 board review<\/h1>/)
    expect(html).toContain(shareGateCopy.sharedBy("Ada Lindqvist"))
    expect(html).toContain(shareGateCopy.toEdit)
    expect(html).toMatch(new RegExp(`${href}[^>]*>${shareGateCopy.signUp}</a>`))
    expect(html).toMatch(new RegExp(`${href}[^>]*>${shareGateCopy.logIn}</a>`))
  })

  it("asks to sign up to view a view link, and drops the owner it does not know", () => {
    const html = page({ ok: true, name: "Pitch", owner: null, role: "can-view" })
    expect(html).toContain(shareGateCopy.toView)
    expect(html).not.toContain(shareGateCopy.toEdit)
    expect(html).toContain(shareGateCopy.shared)
  })

  it("shows only a sign-in ask, no deck details, when the deck is not shared by link", () => {
    const html = page({ ok: false, refusal: "deck" })
    expect(html).toContain('data-share-gate="closed"')
    expect(html).toMatch(new RegExp(`<h1[^>]*>${shareGateCopy.closedTitle}</h1>`))
    expect(html).toMatch(new RegExp(`${href}[^>]*>${shareGateCopy.signIn}</a>`))
    expect(html).not.toContain(shareGateCopy.signUp)
    expect(html).not.toContain(shareGateCopy.logIn)
  })

  it("shows a busy blank page while it asks", () => {
    const html = page("loading")
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain("<a")
  })
})

describe("asking for the share gate", () => {
  const answering = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => Response.json(body, { status }))

  it("asks the gate by deck and reads a shared or refused answer", async () => {
    const send = answering(200, { ok: true, name: "Pitch", owner: null, role: "can-view" })
    expect(await loadShareGate("deck1", send)).toEqual({ ok: true, name: "Pitch", owner: null, role: "can-view" })
    expect(send.mock.calls[0]?.[0]).toBe("/decks/share/gate?deck=deck1")
    expect(await loadShareGate("deck1", answering(200, { ok: false, refusal: "deck" }))).toEqual({
      ok: false,
      refusal: "deck",
    })
  })

  it("gives up on a failed request, an error status or an unreadable answer", async () => {
    expect(await loadShareGate("deck1", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")))).toBe(
      undefined,
    )
    expect(await loadShareGate("deck1", answering(502, { ok: false, refusal: "deck" }))).toBe(undefined)
    expect(await loadShareGate("deck1", answering(200, { ok: true, name: 4 }))).toBe(undefined)
  })
})

describe("the share gate page", () => {
  it("falls back to the sign-in page when the gate cannot be asked", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline")))
    const failed = vi.fn()
    const root = createRoot(window.document.querySelector("div")!)
    await act(async () => root.render(<ShareGatePage id="deck1" onFailed={failed} />))
    await vi.waitFor(() => expect(failed).toHaveBeenCalledOnce())
    expect(window.document.querySelector("[aria-busy]")).not.toBe(null)
    await act(async () => root.unmount())
  })

  it("shows the gate it was given, with links back to this deck", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ ok: true, name: "Pitch", owner: "Ada", role: "can-edit" })),
    )
    const root = createRoot(window.document.querySelector("div")!)
    await act(async () => root.render(<ShareGatePage id="deck1" onFailed={() => undefined} />))
    await vi.waitFor(() => expect(window.document.querySelector("[data-share-gate]")).not.toBe(null))
    const links = [...window.document.querySelectorAll("a")].map((link) => link.getAttribute("href"))
    expect(links).toEqual(["/sign-in?next=%2Fs%2Fdeck1", "/sign-in?next=%2Fs%2Fdeck1"])
    await act(async () => root.unmount())
  })
})
