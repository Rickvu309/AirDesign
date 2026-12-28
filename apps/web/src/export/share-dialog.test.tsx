import { act, createRef, useState } from "react"
import { afterAll, afterEach, expect, it, vi } from "vitest"
import { templateCopy } from "@/copy/template-copy"
import type { DeckLink, ShareActions, ShareState } from "./share-state"
import type { ExportChoice } from "./export-choice"
import { openedAs } from "@/lib/testing/opened-as"

const refusals = vi.hoisted(() => [] as string[])
vi.mock("@/components/ui/toast", () => ({ toast: { refusal: (text: string) => refusals.push(text) } }))

vi.mock("@airdesign/render", () => ({
  DoomSlide: ({ slide }: { slide: string }) => <i data-preview={slide} />,
}))

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>", {
  pretendToBeVisual: true,
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  getComputedStyle: window.getComputedStyle.bind(window),
  requestAnimationFrame: (run: FrameRequestCallback) => setTimeout(() => run(0), 0),
  cancelAnimationFrame: (id: number) => clearTimeout(id),
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { ShareBody } = await import("./share-body")
const { ShareDialog } = await import("./share-dialog")
const { quietShareActions } = await import("./share-state")
const { shareSamples } = await import("./share-samples")
const { firstChoice } = await import("./export-choice")

let unmount = async () => {}

afterEach(async () => {
  await unmount()
})

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

async function shown(
  share: ShareState | null,
  actions: ShareActions = quietShareActions,
  tab = "share" as const,
  unread?: { readonly onRetry: () => void },
  onChoice?: (choice: ExportChoice) => void,
  product: "deck" | "page" | "motion" = "deck",
) {
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  await act(async () =>
    root.render(
      openedAs(
        product,
        <ShareDialog
          deckName="Plan"
          tab={tab}
          onTab={() => undefined}
          share={share}
          actions={actions}
          choice={firstChoice(4)}
          count={4}
          onMakeTemplate={() => undefined}
          {...(unread === undefined ? {} : { failed: true, onRetry: unread.onRetry })}
          {...(onChoice === undefined ? {} : { onChoice })}
        />,
      ),
    ),
  )
  unmount = async () => {
    await act(async () => root.unmount())
    host.remove()
  }
  return window.document.body
}

const button = (page: HTMLElement, name: string) =>
  [...page.querySelectorAll("button")].find((each) => each.textContent?.trim() === name)

const pressAgain = (pressed: HTMLElement | undefined) =>
  pressed?.dispatchEvent(new window.MouseEvent("click", { bubbles: true, detail: 2 }))

it("lets the owner invite, change roles and make a template from a deck", async () => {
  const page = await shown(shareSamples.deck)
  expect(page.querySelector(`input[placeholder="${templateCopy.invitePlaceholder}"]`)).not.toBeNull()
  expect(page.textContent).toContain(templateCopy.you("Ada Lovelace"))
  expect(page.textContent).toContain("linh@acme.com")
  expect(page.querySelector(`[aria-label="${templateCopy.linkPermission}"]`)).not.toBeNull()
  expect(page.querySelector("[data-make-template-entry]")).not.toBeNull()
  expect(button(page, templateCopy.copyLink)).toBeDefined()
  expect(page.textContent).not.toContain("·")
})

it("shows someone shared with the deck who has access without letting them change it", async () => {
  const page = await shown(shareSamples.viewer)
  expect(page.querySelector(`input[placeholder="${templateCopy.invitePlaceholder}"]`)).toBeNull()
  expect(page.querySelector("[data-make-template-entry]")).toBeNull()
  expect(page.querySelector(`[aria-label^="Permission for"]`)).toBeNull()
  expect(page.textContent).not.toContain("@")
  expect(button(page, templateCopy.copyLink)).toBeDefined()
})

it("invites by email through the share actions and refuses a malformed address", async () => {
  const invite = vi.fn()
  const page = await shown(shareSamples.deck, { ...quietShareActions, invite })
  const field = page.querySelector<HTMLInputElement>(`input[placeholder="${templateCopy.invitePlaceholder}"]`)!
  const type = async (value: string) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!
    await act(async () => {
      setter.call(field, value)
      field.dispatchEvent(new window.Event("input", { bubbles: true }))
    })
    await act(async () => button(page, templateCopy.invite)!.click())
  }
  await type("not an email")
  expect(page.textContent).toContain(templateCopy.inviteEmailInvalid)
  await type(" New@Example.com ")
  expect(invite).toHaveBeenCalledWith("new@example.com")
})

it("publishes a template to Community with its title, blank description and tags", async () => {
  const publish = vi.fn(async () => true)
  const page = await shown(shareSamples.templateCommunity, { ...quietShareActions, publish })
  const description = page.querySelector<HTMLTextAreaElement>(
    `textarea[aria-label="${templateCopy.communityPreviewLabel}"]`,
  )!
  expect(description.value).toBe("")
  expect(description.placeholder).toBe(templateCopy.descriptionPlaceholder)
  expect(page.textContent).toContain(templateCopy.accessDescriptions.community)
  await act(async () => button(page, templateCopy.publishTemplate)!.click())
  expect(publish).toHaveBeenCalledWith({
    name: "Strategy review",
    description: "",
    tags: ["Fundraising", "Strategy", "Editorial"],
  })
})

it("holds Community until Publish and sets Restricted or Everyone at once", async () => {
  const setAccess = vi.fn()
  const page = await shown(shareSamples.templateEveryone, { ...quietShareActions, setAccess })
  expect(page.querySelector("[data-community-listing]")).toBeNull()
  await act(async () => page.querySelector<HTMLButtonElement>('[data-access-option="community"]')!.click())
  expect(page.querySelector("[data-community-listing]")).not.toBeNull()
  expect(setAccess).not.toHaveBeenCalled()
  await act(async () => page.querySelector<HTMLButtonElement>('[data-access-option="restricted"]')!.click())
  expect(setAccess).toHaveBeenCalledWith("restricted")
})

it("offers Update when the template has changes nobody has seen", async () => {
  const update = vi.fn(async () => true)
  const page = await shown(shareSamples.templateUnpublished, { ...quietShareActions, update })
  expect(page.textContent).toContain(templateCopy.unpublishedChanges)
  await act(async () => button(page, templateCopy.updatePublished)!.click())
  expect(update).toHaveBeenCalledOnce()
  await unmount()
  const settled = await shown(shareSamples.templateCommunity)
  expect(settled.textContent).not.toContain(templateCopy.unpublishedChanges)
})

const formatsOn = (page: HTMLElement) =>
  [...page.querySelectorAll("[data-export-format]")].map((each) => each.textContent)

it("offers PDF, PNG and PPTX, and picking PPTX chooses it", async () => {
  const onChoice = vi.fn()
  const page = await shown(shareSamples.deck, quietShareActions, "export" as never, undefined, onChoice)
  expect(page.textContent).toContain(templateCopy.exportAllSlides(4))
  expect(formatsOn(page)).toEqual(["PDF", "PNG", "PPTX"])
  expect(page.querySelector('[data-export-format="pdf"]')?.getAttribute("aria-checked")).toBe("true")
  expect(page.querySelector('[data-export-format="png"]')?.getAttribute("aria-checked")).toBe("false")
  await act(async () => page.querySelector<HTMLButtonElement>('[data-export-format="pptx"]')!.click())
  expect(onChoice).toHaveBeenCalledWith({ ...firstChoice(4), format: "pptx" })
})

it("offers a page only PDF and PNG", async () => {
  const page = await shown(shareSamples.deck, quietShareActions, "export" as never, undefined, undefined, "page")
  expect(formatsOn(page)).toEqual(["PDF", "PNG"])
})

it("says who has access could not load, and tries again on request", async () => {
  const onRetry = vi.fn()
  const page = await shown(null, quietShareActions, "share", { onRetry })
  expect(page.querySelector("[data-share-unread]")?.textContent).toContain(templateCopy.shareUnread)
  await act(async () => button(page, templateCopy.retry)!.click())
  expect(onRetry).toHaveBeenCalledOnce()
})

it("shows Copied only once the clipboard took the link, and says so when it did not", async () => {
  const writeText = vi.fn(async () => {
    throw new Error("denied")
  })
  Object.defineProperty(window.navigator, "clipboard", { value: { writeText }, configurable: true })
  const page = await shown(shareSamples.deck)
  await act(async () => button(page, templateCopy.copyLink)!.click())
  expect(writeText).toHaveBeenCalledWith(shareSamples.deck.linkUrl)
  expect(button(page, templateCopy.linkCopied)).toBeUndefined()
  expect(refusals).toContain(templateCopy.copyFailed)
  writeText.mockResolvedValue(undefined as never)
  await act(async () => button(page, templateCopy.copyLink)!.click())
  expect(button(page, templateCopy.linkCopied)).toBeDefined()
})

it("opens a private video to viewers once its link is copied, and Undo puts back what was", async () => {
  const writeText = vi.fn(async () => undefined)
  Object.defineProperty(window.navigator, "clipboard", { value: { writeText }, configurable: true })
  const { open, watched: opened, undo } = templateCopy.closedLink
  const video = { ...shareSamples.deck, access: "restricted", deckLinkRole: "can-edit" } as const
  const setLink = vi.fn(async (_: DeckLink) => true)
  let byHand = (_: ShareState): void => undefined
  function Video() {
    const [share, setShare] = useState<ShareState>(video)
    byHand = setShare
    const change = async (link: DeckLink) => {
      setShare({ ...share, access: link.access, deckLinkRole: link.role })
      return setLink(link)
    }
    const actions = { ...quietShareActions, setLink: change }
    const props = { primaryButton: createRef<HTMLButtonElement>(), canMakeTemplate: false }
    const quiet = () => undefined
    return <ShareBody share={share} actions={actions} {...props} onMakingStep={quiet} onClose={quiet} />
  }
  const host = window.document.createElement("div")
  const root = createRoot(host)
  await act(async () => root.render(openedAs("motion", <Video />)))
  writeText.mockRejectedValueOnce(new Error("denied"))
  await act(async () => button(host, open)!.click())
  expect(setLink).not.toHaveBeenCalled()
  await act(async () => button(host, open)!.click())
  expect(setLink).toHaveBeenLastCalledWith({ access: "everyone", role: "can-view" })
  expect(host.textContent).toContain(opened)
  await act(async () => button(host, undo)!.click())
  await act(async () => pressAgain(button(host, open)))
  expect(setLink).toHaveBeenLastCalledWith({ access: "restricted", role: "can-edit" })
  expect(button(host, open)).toBeDefined()
  expect(host.textContent).not.toContain(opened)
  await act(async () => button(host, open)!.click())
  expect(button(host, undo)).toBeDefined()
  for (const [access, deckLinkRole] of [
    ["everyone", "can-edit"],
    ["everyone", "can-view"],
  ] as const) {
    await act(async () => byHand({ ...video, access, deckLinkRole }))
    expect(button(host, undo)).toBeUndefined()
    expect(host.textContent).not.toContain(opened)
  }
  await act(async () => root.unmount())
})

it("says a copied link to a private file is private, and opens it to viewers only when its owner asks", async () => {
  Object.defineProperty(window.navigator, "clipboard", { value: { writeText: async () => {} }, configurable: true })
  const { invited, offer } = templateCopy.closedLink
  for (const product of ["deck", "page"] as const) {
    const setLink = vi.fn(async (_: DeckLink) => true)
    const actions = { ...quietShareActions, setLink }
    const closed = { ...shareSamples.deck, access: "restricted", deckLinkRole: "can-edit" } as const
    const own = await shown(closed, actions, "share", undefined, undefined, product)
    expect(own.textContent).not.toContain(invited)
    await act(async () => button(own, templateCopy.copyLink)!.click())
    expect(own.textContent).toContain(invited)
    await act(async () => pressAgain(button(own, offer)))
    expect(setLink).not.toHaveBeenCalled()
    await act(async () => button(own, offer)!.click())
    expect(setLink).toHaveBeenCalledExactlyOnceWith({ access: "everyone", role: "can-view" })
    expect(own.textContent).not.toContain(invited)
    await unmount()
    const open = await shown({ ...closed, access: "everyone" }, actions, "share", undefined, undefined, product)
    await act(async () => button(open, templateCopy.copyLink)!.click())
    expect(open.textContent).not.toContain(invited)
    await unmount()
  }
})

it("tells an invited person that a link is private, without an offer to open it", async () => {
  const setLink = vi.fn(async () => true)
  const actions = { ...quietShareActions, setLink }
  const seen = { ...shareSamples.viewer, access: "restricted" } as const
  for (const product of ["deck", "page", "motion"] as const) {
    const page = await shown(seen, actions, "share", undefined, undefined, product)
    await act(async () => button(page, templateCopy.copyLink)!.click())
    expect(page.textContent).toContain(templateCopy.closedLink.invited)
    expect(button(page, templateCopy.closedLink.offer)).toBeUndefined()
    await unmount()
  }
  expect(setLink).not.toHaveBeenCalled()
})

it("shows live multi-slide export progress and falls back to Exporting… without progress", async () => {
  const { exportCopy } = await import("@/copy/export-copy")
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  const render = (progress?: { readonly done: number; readonly total: number }) =>
    act(async () =>
      root.render(
        openedAs(
          "deck",
          <ShareDialog
            deckName="Plan"
            tab="export"
            onTab={() => undefined}
            share={shareSamples.deck}
            choice={{ ...firstChoice(4), format: "png" }}
            count={4}
            exporting
            {...(progress === undefined ? {} : { progress })}
          />,
        ),
      ),
    )
  unmount = async () => {
    await act(async () => root.unmount())
    host.remove()
  }
  await render({ done: 2, total: 4 })
  expect(button(window.document.body, exportCopy.exportingProgress(2, 4))).toBeDefined()
  await render({ done: 1, total: 1 })
  expect(button(window.document.body, exportCopy.exporting)).toBeDefined()
  await render(undefined)
  expect(button(window.document.body, exportCopy.exporting)).toBeDefined()
})
