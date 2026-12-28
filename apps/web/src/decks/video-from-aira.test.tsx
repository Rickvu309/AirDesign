import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"

const page = await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/aira" })
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    navigator: window.navigator,
    HTMLElement: window.HTMLElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: (run: FrameRequestCallback) => setTimeout(() => run(0), 0),
    cancelAnimationFrame: (id: number) => clearTimeout(id),
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  vi.stubEnv("VITE_AIR_MOTION", "on")
  return window
})

const { createRoot } = await import("react-dom/client")
const { DescribeDeck } = await import("./describe-deck")
const { homeCopy } = await import("@/copy/home-copy")
const { newFilePath, newFileStart } = await import("@/lib/new-file")

const host = document.createElement("div")
document.body.append(host)

afterAll(() => {
  page.close()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const submit = () =>
  act(async () => {
    host
      .querySelector("[data-describe-deck]")!
      .dispatchEvent(new page.Event("submit", { bubbles: true, cancelable: true }))
  })

it("starts a video from words that ask for one, or from the choice under the box, once videos are open", async () => {
  const asked: { readonly text: string; readonly product: string }[] = []
  const root = createRoot(host)
  const show = (words: string) =>
    act(async () =>
      root.render(
        <DescribeDeck
          key={words}
          initial={words}
          onDescribe={(text, file) =>
            asked.push({ text, product: newFileStart(new URL(newFilePath(file), page.location.origin).search).product })
          }
        />,
      ),
    )
  await show("A video about our new app")
  await submit()
  await show("Our new app")
  await act(async () => host.querySelector<HTMLElement>("[data-file-choice]")!.click())
  await act(async () => page.document.querySelectorAll<HTMLElement>("[role=menuitemradio]")[1]!.click())
  expect(host.querySelector("[data-file-choice]")!.getAttribute("data-file-choice")).toBe("motion")
  expect(host.querySelector("[data-file-choice]")!.textContent).toBe(homeCopy.kinds.motion)
  await submit()
  expect(asked).toEqual([
    { text: "A video about our new app", product: "motion" },
    { text: `Our new app\n\n${homeCopy.chose.motion}`, product: "motion" },
  ])
  await act(async () => root.unmount())
})
