import { act, Suspense } from "react"
import { afterAll, expect, it, vi } from "vitest"

const module = "jsdom"
const { JSDOM } = await import(module)
const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", {
  url: "https://studio.example/s/Deck_42",
})
const window: Window & typeof globalThis = dom.window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  navigator: window.navigator,
  HTMLElement: window.HTMLElement,
  HTMLButtonElement: window.HTMLButtonElement,
  Element: window.Element,
  Node: window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { pageLoadCopy } = await import("@/copy/page-load-copy")
const { productCopy } = await import("@/copy/product-copy")
const { lazyPage, loadFailedReport } = await import("./page-load-failed")

afterAll(() => {
  vi.unstubAllGlobals()
  dom.window.close()
})

const gone = () =>
  new TypeError("Failed to fetch dynamically imported module: https://studio.example/assets/editor-a1.js?deck=Deck_42")

function recovery() {
  const reports: unknown[] = []
  return {
    reports,
    recovery: {
      waits: [1],
      wait: async () => undefined,
      servedBuild: async () => "none" as const,
      reloaded: () => false,
      reload: () => false,
      report: (error: unknown) => void reports.push(error),
    },
  }
}

async function shown(Page: () => React.ReactNode) {
  const host = document.createElement("div")
  document.body.replaceChildren(host)
  const errors = { uncaught: [] as unknown[] }
  const root = createRoot(host, { onUncaughtError: (error) => void errors.uncaught.push(error) })
  const settle = async (step: () => void | Promise<void>) => {
    try {
      await act(step)
    } catch (error) {
      if (!errors.uncaught.includes(error)) errors.uncaught.push(error)
    }
  }
  await settle(() =>
    root.render(
      <Suspense>
        <Page />
      </Suspense>,
    ),
  )
  await settle(() => new Promise((done) => setTimeout(done, 0)))
  return { host, errors, unmount: () => settle(() => root.unmount()) }
}

it("a page that cannot load says one sentence, focuses Reload and reports one failed load", async () => {
  const { reports, recovery: loader } = recovery()
  const Page = lazyPage<object>(() => Promise.reject(gone()), loader)
  const { host, errors, unmount } = await shown(() => <Page />)
  const alert = host.querySelector('[role="alert"]')
  expect(alert?.textContent).toBe(pageLoadCopy.failed)
  const button = host.querySelector("button")
  expect(button?.textContent).toBe(productCopy.reload)
  expect(document.activeElement).toBe(button)
  expect(reports).toHaveLength(1)
  expect(errors.uncaught).toEqual([])
  await unmount()
})

it("a page that crashes while it loads still reaches error tracking as a crash, not the failed-load page", async () => {
  const { reports, recovery: loader } = recovery()
  const crash = new RangeError("Maximum call stack size exceeded")
  const Page = lazyPage<object>(() => Promise.reject(crash), loader)
  const { host, errors, unmount } = await shown(() => <Page />)
  expect(host.querySelector('[role="alert"]')).toBeNull()
  expect(errors.uncaught).toEqual([crash])
  expect(reports).toEqual([])
  await unmount()
})

it("reports a failed load as its own kind with deck addresses and secrets scrubbed", () => {
  const report = loadFailedReport(
    new TypeError("Failed to fetch dynamically imported module: https://studio.example/s/Deck_42?token=abc123"),
  )
  expect(report.type).toBe("PageLoadFailed")
  expect(report.handled).toBe(true)
  expect(report.stack).not.toContain("Deck_42")
  expect(report.stack).not.toContain("abc123")
  expect(report.stack).toContain("Failed to fetch dynamically imported module")
})

it("the page's own line for a first script that cannot load says the same sentence and button", () => {
  const html = Object.values(
    import.meta.glob<string>("../index.html", { query: "?raw", import: "default", eager: true }),
  ).join("")
  expect(html).toContain(pageLoadCopy.failed)
  expect(html).toMatch(new RegExp(`>\\s*${productCopy.reload}\\s*</button>`))
})
