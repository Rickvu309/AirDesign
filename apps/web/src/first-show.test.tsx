import { act, type ReactNode } from "react"
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest"
import { Button } from "./components/ui/button"
import type { ShowtimeProps } from "./showtime/showtime"

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body><div></div></body></html>", {
  url: "http://localhost/",
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  sessionStorage: window.sessionStorage,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { AccountProfile } = await import("./account/account-profile")
const { accountCopy } = await import("./copy/account-copy")
const { clearFirstRequest, peekFirstRequest } = await import("./lib/first-request")
const { FirstShow } = await import("./first-show")

type Given = { name: string | null | undefined; path?: string; wide?: boolean; load?: () => Promise<never> }
let show: ShowtimeProps | undefined
let leave: () => Promise<void> = async () => undefined
const navigate = vi.fn()
const words = () => window.document.body.textContent
const plain = () => words()?.includes(accountCopy.nameTitle)

function StandIn(props: ShowtimeProps) {
  show = props
  return <p>on stage: {props.name ?? "nobody"}</p>
}

async function visit({ name, path = "/", wide = true, load }: Given) {
  vi.stubGlobal("fetch", async () =>
    name === undefined
      ? new Response("", { status: 503 })
      : Response.json({ ok: true, account: { email: "ada@example.com", name, format: "standard" } }),
  )
  const root = createRoot(window.document.querySelector("div")!)
  leave = () => act(async () => root.unmount())
  const inside = ({ open, onFirstFile }: Parameters<Parameters<typeof FirstShow>[0]["children"]>[0]): ReactNode => (
    <Button onClick={onFirstFile}>app{open?.made === undefined ? "" : " with a new file"}</Button>
  )
  const at = (nowWide: boolean) =>
    act(async () =>
      root.render(
        <AccountProfile>
          <FirstShow path={path} wide={nowWide} navigate={navigate} load={load ?? (() => Promise.resolve(StandIn))}>
            {inside}
          </FirstShow>
        </AccountProfile>,
      ),
    )
  await at(wide)
  for (let turn = 0; turn < 3; turn += 1) await act(async () => new Promise((done) => setTimeout(done)))
  return { turnNarrow: () => at(false) }
}

beforeEach(() => {
  show = undefined
  navigate.mockReset()
  clearFirstRequest()
})
afterEach(() => leave())
afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

it("plays for a new person, and not for one with a name", async () => {
  await visit({ name: null })
  expect(words()).toBe("on stage: nobody")
  await leave()
  await visit({ name: "Ada" })
  expect(words()).toBe("app")
})

it.each([
  ["on a phone", { wide: false }],
  ["on a link to someone's file", { path: "/s/abc" }],
  ["when the show cannot load", { load: () => Promise.reject(new Error("offline")) }],
])("asks for the name on the plain page %s", async (_where, given) => {
  await visit({ name: null, ...given })
  expect(plain()).toBe(true)
})

it("shows the plain name page after a skip without a name", async () => {
  await visit({ name: null })
  await act(async () => show!.onSkip())
  expect(plain()).toBe(true)
  expect(navigate).not.toHaveBeenCalled()
})

it("lands on All files after a skip with a name", async () => {
  await visit({ name: null })
  await act(async () => show!.onName("Ada"))
  expect(words()).toContain("on stage")
  await act(async () => show!.onSkip())
  expect(words()).toBe("app")
  expect(navigate).toHaveBeenCalledWith("/all")
})

it("opens the editor with the request under the show, and stays there when the show ends", async () => {
  await visit({ name: null })
  await act(async () => show!.onName("Ada"))
  await act(async () => show!.onTopic("why cats run the internet", () => undefined))
  expect(peekFirstRequest()).toBe("why cats run the internet")
  expect(navigate.mock.calls).toEqual([["/s"]])
  expect(words()).toContain("app with a new file")
  await act(async () => show!.onEnd())
  expect(words()).toBe("app with a new file")
  expect(navigate).toHaveBeenCalledTimes(1)
})

it("replays from the topic for a person with a name, or opens a blank file when it cannot play", async () => {
  await visit({ name: "Ada" })
  await act(async () => window.document.querySelector("button")!.click())
  expect(words()).toContain("on stage: Ada")
  await act(async () => show!.onBroken())
  expect(navigate).toHaveBeenCalledWith("/s")
})

it("covers the app while the show loads, so nothing under it can be pressed", async () => {
  await visit({ name: "Ada", load: () => new Promise(() => undefined) })
  await act(async () => window.document.querySelector("button")!.click())
  expect(words()).toBe("")
})

it("gives way to the plain page when the window turns too narrow for the editor", async () => {
  const { turnNarrow } = await visit({ name: null })
  await turnNarrow()
  expect(plain()).toBe(true)
})

it("opens a blank file, and never asks for a name again, when the account did not load", async () => {
  await visit({ name: undefined })
  await act(async () => window.document.querySelector("button")!.click())
  expect(words()).toBe("app")
  expect(navigate).toHaveBeenCalledWith("/s")
})
