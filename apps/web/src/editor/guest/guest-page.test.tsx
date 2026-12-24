import { deckFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { productCopy } from "@/copy/product-copy"
import { sharedDeckCopy, sharedFileCopy } from "@/copy/shared-deck-copy"
import { readGuestDeck, type GuestDeck } from "./guest-deck"
import { GuestView } from "./guest-page"

const reads = vi.hoisted(() => ({ count: 0 }))
vi.mock("@airdesign/doom", async (original) => {
  const real = await original<typeof doom>()
  return {
    ...real,
    readFold: (raw: unknown) => {
      reads.count += 1
      return real.readFold(raw)
    },
  }
})

const view = doom.doomFromTree({ theme: testTheme, slides: [{ name: "One", children: [] }] }).doom
const fold = doom.foldToJson(view)
const signIn = "/sign-in?next=%2Fs%2Fdeck1"
const shared = (role: "can-view" | "can-edit", owner: string | null = "Ada Lindqvist"): GuestDeck => ({
  ok: true,
  name: "Q3 board review",
  owner,
  role,
  view,
})
const page = (guest: GuestDeck | "loading") =>
  renderToStaticMarkup(<GuestView id="deck1" guest={guest} signIn={signIn} />)
const answering =
  (status: number, body: unknown): typeof fetch =>
  async () =>
    new Response(JSON.stringify(body), { status })

describe("the page a signed-out guest sees", () => {
  it("shows a Can edit deck with who shared it, the sign-up line and the sign-in button", () => {
    const html = page(shared("can-edit"))
    expect(html).toMatch(/<h1[^>]*>Q3 board review<\/h1>/)
    expect(html).toContain(sharedFileCopy.deck.sharedToEdit("Ada Lindqvist"))
    expect(html).toContain(`href="${signIn}"`)
    expect(html).toContain(`>${sharedDeckCopy.signIn}</a>`)
  })

  it("shows a Can view deck with who shared it and the same button, and no line when the owner is unnamed", () => {
    const named = page(shared("can-view"))
    expect(named).toContain(sharedFileCopy.deck.sharedBy("Ada Lindqvist"))
    expect(named).not.toContain(sharedFileCopy.deck.sharedToEdit("Ada Lindqvist"))
    expect(named).toContain(`>${sharedDeckCopy.signIn}</a>`)
    expect(page(shared("can-view", null))).not.toMatch(/<\/h1><p/)
    expect(page(shared("can-edit", null))).toContain(sharedFileCopy.deck.sharedToEdit(null))
  })

  it("asks to sign in, with no deck details, when the deck is not shared by link", () => {
    const html = page({ ok: false })
    expect(html).toContain('data-guest-page="closed"')
    expect(html).toContain(sharedDeckCopy.closedTitle)
    expect(html).toMatch(new RegExp(`href="${signIn.replace("?", "\\?")}"[^>]*>${sharedDeckCopy.signIn}</a>`))
    expect(html).not.toContain("Q3 board review")
  })

  it("offers Reload instead of sign in when newer code wrote the deck", () => {
    const html = page({ ok: false, newer: true })
    expect(html).toContain(productCopy.newerVersionPage)
    expect(html).toMatch(new RegExp(`<button[^>]*>${productCopy.reload}</button>`))
    expect(html).not.toContain(sharedDeckCopy.signIn)
  })

  it("shows a blank busy page while it loads", () => {
    expect(page("loading")).toContain('aria-busy="true"')
  })
})

describe("reading a guest deck", () => {
  it("reads a shared deck, a refusal, and treats anything else as a failed request", async () => {
    const ok = { ok: true, name: "Pitch", owner: null, role: "can-edit", rev: 1, fold }
    reads.count = 0
    const read = await readGuestDeck("deck1", answering(200, ok))
    expect(reads.count).toBe(1)
    expect(read).toMatchObject({ ok: true, name: "Pitch", owner: null, role: "can-edit" })
    expect(await readGuestDeck("deck1", answering(404, { ok: false, refusal: "deck" }))).toEqual({ ok: false })
    expect(await readGuestDeck("deck1", answering(500, { ok: false, refusal: "internal" }))).toBeUndefined()
    expect(await readGuestDeck("deck1", answering(200, { ok: true, name: "Pitch" }))).toBeUndefined()
    expect(
      await readGuestDeck("deck1", async () => {
        throw new TypeError("offline")
      }),
    ).toBeUndefined()
  })

  it("asks for the deck by id on the guest route, naming this code's deck format", async () => {
    const asked: string[] = []
    await readGuestDeck("deck1", async (path, init) => {
      asked.push(String(path), String(new Headers(init?.headers).get("x-airdesign-format")))
      return new Response("{}", { status: 404 })
    })
    expect(asked).toEqual(["/decks/guest/fold?deck=deck1", String(deckFormat)])
  })
})
