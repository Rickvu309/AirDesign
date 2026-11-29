import * as doom from "@airdesign/doom"
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { expect, it } from "vitest"
import { TextLines } from "./node-text.js"
import { testTheme } from "@airdesign/doom/testing"

const run = (figures?: "tabular"): doom.ResolvedRun => ({
  text: "11.1",
  size: 32,
  font: "Inter",
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  color: testTheme.colors.text,
  tracking: 0,
  ...(figures === undefined ? {} : { figures }),
})

it("paints tabular figures only on the runs that ask for them", async () => {
  const host = document.createElement("div")
  const root = createRoot(host)
  const line = { start: 0, end: 4, x: 0, y: 0, w: 100, h: 40, ink: 60, align: "right" as const }
  await act(async () => root.render(createElement(TextLines, { lines: [{ ...line, runs: [run("tabular"), run()] }] })))
  const [tabular, proportional] = [...host.querySelectorAll<HTMLElement>("[data-run]")]
  expect(tabular?.style.fontVariantNumeric).toBe("tabular-nums")
  expect(proportional?.style.fontVariantNumeric).toBe("")
  await act(async () => root.unmount())
})

it("paints a style at 400, 500, 600 and 700 as four different faces", async () => {
  const theme = { ...testTheme, fonts: { ...testTheme.fonts, body: "Source Serif 4" } }
  const measure = doom.measureWith({})
  const host = document.createElement("div")
  const root = createRoot(host)
  const lines = [400, 500, 600, 700].flatMap(
    (weight) =>
      measure(
        doom.textFromMarkdown("Revenue", "body"),
        { ...theme, textStyles: { ...theme.textStyles, body: { ...theme.textStyles.body, font: "body", weight } } },
        null,
      ).lines,
  )
  await act(async () => root.render(createElement(TextLines, { lines })))
  const painted = [...host.querySelectorAll<HTMLElement>("[data-run]")].map(
    (run) => `${run.style.fontFamily} ${run.style.fontWeight}`,
  )
  expect(painted).toHaveLength(4)
  expect(new Set(painted).size).toBe(4)
  expect(painted[1]).toContain("source%20serif%204%20medium")
  expect(painted[2]).toContain("source%20serif%204%20semibold")
  expect(painted[3]).toMatch(/^"airdesign-font-source%20serif%204".* 700$/)
  await act(async () => root.unmount())
})
