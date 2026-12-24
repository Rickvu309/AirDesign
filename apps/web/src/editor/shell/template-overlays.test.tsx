import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import { exportCopy } from "@/copy/export-copy"
import { templateCopy } from "@/copy/template-copy"
import type { ExportFlow } from "@/export/export-flow"
import { inDeck, openedAs } from "@/lib/testing/opened-as"
import { sampleDeck } from "@/samples/sample-slides"
import { TemplateOverlays, type TemplateMode } from "./template-overlays"

vi.mock("@airdesign/render", () => ({ DoomSlide: () => <i /> }))

const exporting = {
  exported: true,
  dismissExported: () => undefined,
  control: {
    openDialog: () => undefined,
    target: { live: { view: () => sampleDeck.doom, subscribe: () => () => undefined }, slides: ["s:1"] },
    printing: null,
  },
} as unknown as ExportFlow

const mode = (more: Partial<TemplateMode>): TemplateMode => ({
  access: undefined,
  canMake: true,
  making: false,
  make: () => undefined,
  fromShare: undefined,
  offer: undefined,
  postExport: false,
  ...more,
})

it("offers Make template after an export only to the deck's owner", () => {
  const html = (canMake: boolean) => inDeck(<TemplateOverlays mode={mode({ canMake })} exporting={exporting} />)
  expect(html(true)).toContain("data-post-export-nudge")
  expect(html(false)).toBe("")
})

it("offers a page's export again, so its file is one click away, and waits while it exports", () => {
  const exportAgain = vi.fn()
  const page = (printing: object | null) =>
    ({
      ...exporting,
      exportAgain,
      control: { ...exporting.control, printing },
    }) as unknown as ExportFlow
  const html = (printing: object | null) =>
    renderToStaticMarkup(
      openedAs("page", <TemplateOverlays mode={mode({ canMake: false })} exporting={page(printing)} />),
    )
  expect(html(null)).toContain(`<span>${exportCopy.again}</span>`)
  expect(html(null)).not.toContain(templateCopy.makeTemplate)
  expect(html(null)).not.toMatch(/disabled=""/)
  expect(html({})).toMatch(/<button[^>]*disabled=""/)
})

it("leaves a template deck's pill to the editor and never offers to make it again", () => {
  const markup = inDeck(
    <TemplateOverlays mode={mode({ access: "community", canMake: false, postExport: true })} exporting={exporting} />,
  )
  expect(markup).toBe("")
})
