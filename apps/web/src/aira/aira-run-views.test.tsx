import type { Run, RunRow } from "@airdesign/catalog"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { airaCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import { ExchangeView } from "./aira-reply"
import { AiraPlanDock } from "./aira-plan-dock"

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

it("shows the brief, six numbered plan rows with states, and the full outline count", () => {
  const view = renderToStaticMarkup(
    <ExchangeView
      exchange={{ asked: "Review the quarter", run, steps: [], end: "working", runs: [] }}
      resets={undefined}
      onUndo={undefined}
      onRetry={undefined}
    />,
  )
  const outline = view.match(/<section\b[^>]*data-aira-outline[^>]*>(.*?)<\/section>/su)?.[1] ?? ""
  expect(outline).toContain("Board")
  expect(outline).toContain("Quiet")
  expect(outline).toContain(airaCopy.showAllRows(20))
  expect([...outline.matchAll(/data-plan-state="([^"]+)"/gu)].map(([, state]) => state)).toEqual([
    "done",
    "checking",
    "left",
    "planned",
    "planned",
    "planned",
  ])
})

it("advances only for done rows even if a checking row has a slide or a row is left", () => {
  const view = renderToStaticMarkup(<AiraPlanDock run={run} />)
  const progress = view.match(/<progress\b[^>]*>/u)?.[0] ?? ""
  expect(view).toContain(airaCopy.checkingSlide(2))
  expect(progress).toContain('value="1"')
  expect(progress).toContain('max="20"')
})

it("summarizes an interrupted run from row states and keeps the reason and Undo", () => {
  const view = renderToStaticMarkup(
    <ExchangeView
      exchange={{ asked: "Review the quarter", run, steps: [], end: "stopped", runs: ["edit"] }}
      resets={undefined}
      onUndo={() => undefined}
      onRetry={undefined}
    />,
  )
  const summary = view.match(/<section\b[^>]*data-aira-summary[^>]*>(.*?)<\/section>/su)?.[1] ?? ""
  expect(summary).toContain(airaCopy.runVerdict(1, 20, 1))
  expect(summary).toContain("No forecast")
  expect(summary).toContain(airaCopy.stoppedBeforeCheck)
  expect(summary).toContain(`>${productCopy.undo}</button>`)
})

it("shows no outline for rows built from the slides Aira changed without a plan, only the summary", () => {
  const view = renderToStaticMarkup(
    <ExchangeView
      exchange={{ asked: "Build the deck", run, unplanned: true, steps: [], end: "done", runs: ["edit"] }}
      resets={undefined}
      onUndo={() => undefined}
      onRetry={undefined}
    />,
  )
  expect(view).not.toContain("data-aira-outline")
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
    <ExchangeView
      exchange={{ asked: "Review the quarter", run: ended, steps: [], end: "done", runs: ["edit"] }}
      resets={undefined}
      onUndo={() => undefined}
      onRetry={undefined}
    />,
  )
  const verdict = view.match(/<[^>]*data-aira-verdict[^>]*>(.*?)<\//su)?.[1] ?? ""
  expect(verdict).toBe(airaCopy.runVerdict(3, 4, 2))
  expect(airaCopy.runVerdict(3, 4, 2)).toMatch(/^3 of 4\b/u)
  expect(airaCopy.runVerdict(4, 4, 4)).toMatch(/^All 4\b/u)
  expect(airaCopy.runVerdict(4, 4, 3)).not.toBe(airaCopy.runVerdict(4, 4, 4))
  expect(view).toContain("No forecast")
})

it("folds Aira's closing reply under the receipt", () => {
  const closing = "Every slide is checked. The forecast slide needs your numbers."
  const view = renderToStaticMarkup(
    <ExchangeView
      exchange={{ asked: "Review the quarter", run, steps: [{ kind: "text", text: closing }], end: "done", runs: [] }}
      resets={undefined}
      onUndo={undefined}
      onRetry={undefined}
    />,
  )
  const summary = view.match(/<section\b[^>]*data-aira-summary[^>]*>(.*)<\/section>/su)?.[1] ?? ""
  const showReply = airaCopy.showReply.replaceAll("'", "&#x27;")
  expect(summary).toContain(showReply)
  expect(view.indexOf("data-aira-summary")).toBeLessThan(view.indexOf(showReply))
  expect(view).not.toContain(closing)
})
