import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import type { Run } from "@airdesign/catalog"
import { AiraPlanDock } from "./aira-plan-dock"

it("shows every row's title and state with a checked count", () => {
  const run: Run = {
    brief: { audience: "Board", answer: "Renewals drove growth", style: "Quiet" },
    rows: [
      {
        key: "s1",
        job: "results",
        title: "Renewals drove growth",
        state: "done",
        slide: "s:1",
        attempts: 1,
        looked: true,
      },
      { key: "s2", job: "drivers", title: "Retention has improved", state: "checking", attempts: 1, looked: false },
      { key: "s3", job: "market", title: "The market is expanding", state: "planned", attempts: 0, looked: false },
      {
        key: "s4",
        job: "outlook",
        title: "Margins will recover",
        state: "left",
        attempts: 0,
        looked: false,
        reason: "No forecast",
      },
    ],
  }
  const view = renderToStaticMarkup(<AiraPlanDock run={run} />)
  expect(view).toContain("(1/4)")
  for (const row of run.rows) {
    expect(view).toContain(row.title)
    expect(view).toContain(`data-plan-state="${row.state}"`)
  }
})
