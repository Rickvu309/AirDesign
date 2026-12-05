import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import type { ExportFlow } from "@/export/export-flow"
import { TemplateOverlays, type TemplateMode } from "./template-overlays"

vi.mock("@airdesign/render", () => ({ DoomSlide: () => <i /> }))

const exporting = {
  exported: true,
  dismissExported: () => undefined,
  control: {
    openDialog: () => undefined,
    target: { live: { view: () => ({}), subscribe: () => () => undefined }, slides: ["s:1"] },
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
  const html = (canMake: boolean) =>
    renderToStaticMarkup(<TemplateOverlays mode={mode({ canMake })} exporting={exporting} />)
  expect(html(true)).toContain("data-post-export-nudge")
  expect(html(false)).toBe("")
})

it("marks a template deck with its pill and never offers to make it again", () => {
  const markup = renderToStaticMarkup(
    <TemplateOverlays mode={mode({ access: "community", canMake: false, postExport: true })} exporting={exporting} />,
  )
  expect(markup).toContain('data-template-badge="community"')
  expect(markup).not.toContain("data-post-export-nudge")
})
