import type { Run, RunRow } from "@airdesign/catalog"
import { act } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, onTestFinished, vi } from "vitest"
import { airaCopy, airaFileCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import { ExchangeView } from "./aira-reply"
import { AiraPlanDock } from "./aira-plan-dock"
import { AiraPlan, AiraRunSummary, type RunSlides } from "./aira-run-views"
import { openedAs } from "@/lib/testing/opened-as"

const rows: readonly RunRow[] = [
  { key: "s1", job: "results", title: "Renewals drove growth", state: "done", slide: "s:1", attempts: 1, looked: true },
  {
    key: "s2",
    job: "drivers",
    title: "Retention has improved",
    state: "checking",
    slide: "s:2",
    attempts: 1,
    looked: false,
  },
  {
    key: "s3",
    job: "outlook",
    title: "Margins will recover",
    state: "left",
    attempts: 0,
    looked: false,
    reason: "No forecast",
  },
  ...Array.from({ length: 17 }, (_, index): RunRow => ({
    key: `extra-${String(index)}`,
    job: "evidence",
    title: `Supporting title ${String(index + 1)}`,
    state: "planned",
    attempts: 0,
    looked: false,
  })),
]
const run: Run = { brief: { audience: "Board", answer: "Renewals drove growth", style: "Quiet" }, rows }

const slides: RunSlides = {
  size: () => ({ w: 1920, h: 1080 }),
  numberOf: (slide) => Number(slide.split(":")[1]),
  paint: (slide) => <i data-painted={slide} />,
  select: () => undefined,
  changed: (runs) => runs,
}

const planOf = (view: string) => view.match(/<section\b[^>]*data-aira-plan-rows[^>]*>(.*?)<\/section>/su)?.[1] ?? ""

it("shows the plan as six numbered rows with states, and the full count", () => {
  const view = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{ asked: "Review the quarter", run, steps: [], end: "working", runs: [] }}
        resets={undefined}
        onUndo={undefined}
        onRetry={undefined}
      />,
    ),
  )
  const plan = planOf(view)
  expect(plan).toContain(airaFileCopy.deck.planTitle(20))
  expect(plan).toContain("Board")
  expect(plan).toContain("Quiet")
  expect(plan).toContain("1. Renewals drove growth")
  expect(plan).toContain(airaCopy.showAllRows(20))
  expect([...plan.matchAll(/data-plan-state="([^"]+)"/gu)].map(([, state]) => state)).toEqual([
    "done",
    "checking",
    "left",
    "planned",
    "planned",
    "planned",
  ])
})

it("puts each slide's thumbnail on its row, stamps only a looked-at slide, and dashes the row being built", () => {
  const view = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{ asked: "Review the quarter", run, steps: [], end: "working", runs: [] }}
        resets={undefined}
        onUndo={undefined}
        onRetry={undefined}
        runSlides={slides}
      />,
    ),
  )
  const rows = planOf(view).split("</li>")
  expect(rows[0]).toContain('data-painted="s:1"')
  expect(rows[0]).toContain("data-aira-stamp")
  expect(rows[1]).toContain('data-painted="s:2"')
  expect(rows[1]).toContain("data-plan-building")
  expect(rows[1]).toContain("data-aira-viewfinder")
  expect(rows[1]?.match(/data-aira-corner/gu)).toHaveLength(4)
  expect(view).not.toContain("data-aira-lens")
  expect(rows[1]).not.toContain("data-aira-stamp")
  expect(rows[2]).not.toContain("data-painted")
  expect(view.match(/data-aira-stamp/gu)).toHaveLength(1)
})

const story = { w: 1080, h: 1920 }
const a4 = { w: 1414, h: 2000 }
const square = { w: 1080, h: 1080 }
const wideDeck = { w: 1920, h: 1080 }
const classicDeck = { w: 1440, h: 1080 }

it.each([
  { name: "a Story", size: story, picture: 17, frame: "width:19px;height:32px" },
  { name: "an A4 page", size: a4, picture: 22, frame: "width:24px;height:33px" },
  { name: "a Square", size: square, picture: 31, frame: "width:33px;height:33px" },
  { name: "a wide deck", size: wideDeck, picture: 42, frame: undefined },
  { name: "a 4:3 deck", size: classicDeck, picture: 42, frame: undefined },
])("frames $name whole on its plan row, before and after its slide exists", ({ size, picture, frame }) => {
  const view = renderToStaticMarkup(
    openedAs(
      size.h < size.w ? "deck" : "page",
      <AiraPlan
        run={run}
        slides={{ ...slides, size: () => size, paint: (_, width) => <i data-width={width} /> }}
        onExpand={undefined}
      />,
    ),
  )
  expect(view.match(/data-width="[^"]*"/gu)).toEqual(Array(2).fill(`data-width="${String(picture)}"`))
  const frames = [...view.matchAll(/<span class="aira-plan-thumb[^"]*"(?: style="([^"]*)")?/gu)].map(
    ([, style]) => style,
  )
  expect(frames).toEqual(Array(6).fill(frame))
})

it.each([
  { name: "a Story", size: story, picture: 42 },
  { name: "an A4 page", size: a4, picture: 53 },
  { name: "a Square", size: square, picture: 75 },
  { name: "a wide deck", size: wideDeck, picture: 101 },
  { name: "a 4:3 deck", size: classicDeck, picture: 101 },
])("deals $name no taller than a 4:3 slide", async ({ size, picture }) => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>")
  Object.defineProperty(window.HTMLElement.prototype, "clientWidth", { value: 326 })
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
  const { createRoot } = await import("react-dom/client")
  const host = document.createElement("div")
  const root = createRoot(host)
  onTestFinished(async () => {
    await act(async () => root.unmount())
    window.close()
    vi.unstubAllGlobals()
  })
  await act(async () =>
    root.render(
      openedAs(
        size.h < size.w ? "deck" : "page",
        <AiraRunSummary
          run={run}
          stopped={false}
          slides={{ ...slides, size: () => size, paint: (_, width) => <i data-width={width} /> }}
          changed={["s:1"]}
        >
          {null}
        </AiraRunSummary>,
      ),
    ),
  )
  expect(host.querySelector("[data-width]")?.getAttribute("data-width")).toBe(String(picture))
})

it("builds the first planned row once no row is being checked, and dashes nothing after the run", () => {
  const fresh: Run = { ...run, rows: rows.map((row) => ({ ...row, state: "planned", looked: false })) }
  const working = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{ asked: "Review the quarter", run: fresh, steps: [], end: "working", runs: [] }}
        resets={undefined}
        onUndo={undefined}
        onRetry={undefined}
      />,
    ),
  )
  expect(planOf(working).split("</li>")[0]).toContain("data-plan-building")
  const ended = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{ asked: "Review the quarter", run, steps: [], end: "stopped", runs: [] }}
        resets={undefined}
        onUndo={undefined}
        onRetry={undefined}
      />,
    ),
  )
  expect(ended).not.toContain("data-plan-building")
  expect(ended).not.toContain("data-aira-viewfinder")
})

it("shows the plan under Aira's opening line", () => {
  const opening = "Seven slides from your notes."
  const view = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{
          asked: "Review the quarter",
          run,
          steps: [{ kind: "text", text: opening }],
          end: "working",
          runs: [],
        }}
        resets={undefined}
        onUndo={undefined}
        onRetry={undefined}
      />,
    ),
  )
  expect(view.indexOf(opening)).toBeLessThan(view.indexOf("data-aira-plan-rows"))
})

it("deals the changed slides into three columns with one numbered line each", () => {
  const view = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{ asked: "Review the quarter", run, steps: [], end: "done", runs: ["s:2", "s:1"] }}
        resets={undefined}
        onUndo={undefined}
        onRetry={undefined}
        runSlides={slides}
      />,
    ),
  )
  const grid = view.match(/<div\b[^>]*data-aira-dealt-slides[^>]*>/u)?.[0] ?? ""
  expect(grid).toContain("grid-cols-3")
  expect([...view.matchAll(/aira-deal-line[^>]*>([^<]*)</gu)].map(([, line]) => line)).toEqual([
    "1. Renewals drove growth",
    "2. Retention has improved",
  ])
})

it("advances only for done rows even if a checking row has a slide or a row is left", () => {
  const view = renderToStaticMarkup(openedAs("deck", <AiraPlanDock run={run} />))
  const progress = view.match(/<progress\b[^>]*>/u)?.[0] ?? ""
  expect(view).toContain(airaFileCopy.deck.checkingSlide(2))
  expect(progress).toContain('value="1"')
  expect(progress).toContain('max="20"')
})

it("summarizes an interrupted run from row states and keeps the reason and Undo", () => {
  const view = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{ asked: "Review the quarter", run, steps: [], end: "stopped", runs: ["edit"] }}
        resets={undefined}
        onUndo={() => undefined}
        onRetry={undefined}
      />,
    ),
  )
  const summary = view.match(/<section\b[^>]*data-aira-summary[^>]*>(.*?)<\/section>/su)?.[1] ?? ""
  expect(summary).toContain(airaFileCopy.deck.runVerdict(1, 20, 1))
  expect(summary).toContain("No forecast")
  expect(summary).toContain(airaFileCopy.deck.stoppedBeforeCheck)
  expect(summary).toContain(`>${productCopy.undo}</button>`)
})

it("names what a finished run's failed checks found, apart from slides never checked", () => {
  const failed = (key: string, problems?: readonly string[]): RunRow => ({
    key,
    job: "results",
    title: `Title ${key}`,
    state: "checking",
    slide: `s:${key}`,
    attempts: 1,
    looked: true,
    ...(problems === undefined ? {} : { problems }),
  })
  const untouched: RunRow = { key: "u", job: "results", title: "Title u", state: "planned", attempts: 0, looked: false }
  const view = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{
          asked: "Build the deck",
          run: { ...run, rows: [failed("a", ["Move the title onto the slide."]), failed("b"), untouched] },
          steps: [],
          end: "done",
          runs: ["edit"],
        }}
        resets={undefined}
        onUndo={() => undefined}
        onRetry={undefined}
      />,
    ),
  )
  const summary = view.match(/<section\b[^>]*data-aira-summary[^>]*>(.*?)<\/section>/su)?.[1] ?? ""
  expect(summary).toContain(airaFileCopy.deck.slideProblems(1))
  expect(summary).not.toContain("Move the title onto the slide.")
  expect(summary).toContain(airaFileCopy.deck.checkFailed)
  expect(summary).toContain(airaFileCopy.deck.noChecksPassed(3))
  expect(summary).not.toContain(airaFileCopy.deck.runVerdict(0, 3, 0))
  expect(summary.split(airaFileCopy.deck.uncheckedSlide)).toHaveLength(2)
})

it("shows no outline for rows built from the slides Aira changed without a plan, only the summary", () => {
  const view = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{ asked: "Build the deck", run, unplanned: true, steps: [], end: "done", runs: ["edit"] }}
        resets={undefined}
        onUndo={() => undefined}
        onRetry={undefined}
      />,
    ),
  )
  expect(view).not.toContain("data-aira-plan-rows")
  expect(view).toContain("data-aira-summary")
})

it("opens the receipt with a verdict that claims no more than the run's rows say", () => {
  const row = (key: string, state: RunRow["state"], looked: boolean, slide?: string): RunRow => ({
    key,
    job: "results",
    title: `Title ${key}`,
    state,
    attempts: 1,
    looked,
    ...(slide === undefined ? {} : { slide }),
  })
  const ended: Run = {
    brief: run.brief,
    rows: [
      row("a", "done", true, "s:1"),
      row("b", "done", true, "s:2"),
      row("c", "done", false, "s:3"),
      { ...row("d", "left", false), reason: "No forecast" },
    ],
  }
  const view = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{ asked: "Review the quarter", run: ended, steps: [], end: "done", runs: ["edit"] }}
        resets={undefined}
        onUndo={() => undefined}
        onRetry={undefined}
      />,
    ),
  )
  const verdict = view.match(/<[^>]*data-aira-verdict[^>]*>(.*?)<\//su)?.[1] ?? ""
  expect(verdict).toBe(airaFileCopy.deck.runVerdict(3, 4, 2))
  expect(airaFileCopy.deck.runVerdict(3, 4, 2)).toMatch(/^3 of 4\b/u)
  expect(airaFileCopy.deck.runVerdict(4, 4, 4)).toMatch(/^All 4\b/u)
  expect(airaFileCopy.deck.runVerdict(4, 4, 3)).not.toBe(airaFileCopy.deck.runVerdict(4, 4, 4))
  expect(view).toContain("No forecast")
})

it("folds Aira's closing reply under the receipt", () => {
  const closing = "Every slide is checked. The forecast slide needs your numbers."
  const view = renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView
        exchange={{ asked: "Review the quarter", run, steps: [{ kind: "text", text: closing }], end: "done", runs: [] }}
        resets={undefined}
        onUndo={undefined}
        onRetry={undefined}
      />,
    ),
  )
  const summary = view.match(/<section\b[^>]*data-aira-summary[^>]*>(.*)<\/section>/su)?.[1] ?? ""
  const showReply = airaCopy.showReply.replaceAll("'", "&#x27;")
  expect(summary).toContain(showReply)
  expect(view.indexOf("data-aira-summary")).toBeLessThan(view.indexOf(showReply))
  expect(view).not.toContain(closing)
})
